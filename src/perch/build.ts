import { join } from "node:path";
import policy from "../cage/network.json";
import type { Arm } from "./arms.ts";
import type { NetworkRule } from "./cage.ts";
import { isTest } from "./candidates.ts";
import type { GitHub } from "./github.ts";
import { cageScript, TESTS_SECONDS } from "./kit.ts";
import { ask, readObject } from "./own-agent.ts";
import { copyRepository, type Copy } from "./repository-copy.ts";
import { doJob, type JobPlan } from "./runner.ts";

export type Commands = { install: string; test: string };

/** What building the Cage for a repository found out. */
export type Built = Commands & {
  /** The commit it was built at. */
  commit: string;
  checkpoint: string;
  /** The coding agent in the checkpoint, with its version. */
  agent: string;
};

/** Why the Cage couldn't be built: which step failed, and what the Cage printed. */
export class BuildError extends Error {
  constructor(
    step: string,
    why: string,
    readonly output = "",
  ) {
    super(`${step} failed. ${why}`);
  }
}

export type BuildPlan = JobPlan & {
  github: GitHub;
  /** Where Canary's own agent reaches its model. */
  modelUrl: string;
  /** The checkpoint of a Cage with no repository in it. */
  empty: string;
  /** Told whether the repository is private, before anything else is read from it. */
  sawVisibility(isPrivate: boolean): void;
  /** Every Arm the checkpoint has to serve. */
  arms: Arm[];
};

const TRIES = 3;
/** Longer than copying a repository or asking Canary's own agent can take. */
const THINKING_SECONDS = 10 * 60;
const INSTALL_SECONDS = 20 * 60;

/** Works out how to install a repository and run its tests, and checkpoints the Cage once both work. */
export async function buildCage(plan: BuildPlan): Promise<Built> {
  const { cage, github } = plan;
  await step("Checking the Cage's network", () => checkLocked(plan));

  await cage.stayAwake(THINKING_SECONDS);
  const { copy, commit } = await step("Reading the repository", () => read(plan));
  try {
    const tests = copy.files.filter((filename) => isTest({ filename }));
    if (!tests.length) throw new BuildError("Testing", "The repository has no test files.");
    const { commands, agent } = await findCommands(plan, copy, tests);

    // A name can be used only once.
    const checkpoint = `${github.repository.replace(/[^a-z\d]+/gi, "-").toLowerCase()}-${Date.now().toString(36)}`;
    await step("Checkpointing the Cage", () => cage.checkpoint(checkpoint));
    await step("Checking the Cage's network", () => checkLocked(plan));
    return { ...commands, commit, checkpoint, agent };
  } finally {
    await copy.remove();
  }
}

async function read({ github, sawVisibility }: BuildPlan) {
  const about = await github.about();
  sawVisibility(about.private);
  const { sha, commit } = await github.commit(about.default_branch);
  return { copy: await copyRepository(github, sha, commit.tree.sha), commit: sha };
}

/** Has Canary's own agent propose commands until a pair works, telling it each time what went wrong. */
async function findCommands(plan: BuildPlan, copy: Copy, tests: string[]) {
  const repository = (await copy.tarball()).toString("base64");
  const question = await describeRepository(copy);
  const failures: { answer: string; error: BuildError }[] = [];
  while (failures.length < TRIES) {
    await plan.cage.stayAwake(THINKING_SECONDS);
    const answer = await step("Choosing the commands", () => ask(plan.modelUrl, question + earlier(failures), plan.signal));
    try {
      const commands = readCommands(answer);
      const { agent } = await tryCommands(plan, commands, { "repository.b64": repository, "test-files": tests.join("\n") + "\n" });
      return { commands, agent };
    } catch (error) {
      if (!(error instanceof CommandsError)) throw error;
      failures.push({ answer, error });
    }
  }
  // What the Cage said tells the Owner more than an answer that couldn't be read.
  throw (failures.findLast(({ error }) => !(error instanceof UnreadableError)) ?? failures.at(-1)!).error;
}

/** A failure that other commands might get past. */
class CommandsError extends BuildError {}
class UnreadableError extends CommandsError {}

function readCommands(answer: string): Commands {
  try {
    const { install, test } = readObject(answer);
    if (typeof install === "string" && typeof test === "string" && test.trim()) return { install: install.trim(), test: test.trim() };
  } catch {
    // Said below.
  }
  throw new UnreadableError("Choosing the commands", "Canary's own agent didn't answer with an install and a test command.", answer);
}

/** What `timeout` makes of a command that didn't end by itself. */
const ENDINGS: Record<string, string> = { 124: "ran out of time", 137: "was killed for taking too long or too much memory" };

/** Installs and tests the repository in a Cage with nothing else in it, and leaves it there. */
async function tryCommands(plan: BuildPlan, { install, test }: Commands, files: Record<string, string>) {
  await step("Restoring the Cage", () => plan.cage.restore(plan.empty));
  const { outputs } = await step("Running the commands in the Cage", async () =>
    doJob(plan, {
      name: "build",
      files,
      script: await cageScript("build"),
      env: { INSTALL: install, TEST: test, INSTALL_SECONDS: String(INSTALL_SECONDS), TESTS_SECONDS: String(TESTS_SECONDS) },
      seconds: INSTALL_SECONDS + 2 * TESTS_SECONDS + 120,
    }),
  );
  if (outputs["database-error"]) throw new BuildError("Starting temporary PostgreSQL", "The test database could not start.", outputs["database-log"]);
  const ending = (name: string) => outputs[`${name}-exit`]?.trim();
  if (!ending("install")) throw new BuildError("Copying the repository into the Cage", "It couldn't be unpacked there.");

  const version = outputs["agent-version"]?.trim() || "no version";
  const other = plan.arms.find((arm) => version.split(" ")[0] !== arm.version);
  if (other) throw new BuildError("Checking the coding agent", `The Cage has ${version}, and Canary compares ${other.agent} ${other.version}.`);

  for (const [name, doing, command] of [
    ["install", "Installing", install],
    ["test", "Testing", test],
  ] as const) {
    const exit = ending(name);
    if (exit === "0") continue;
    const why = ENDINGS[exit ?? ""] ?? `ended with ${exit ?? "no status"}`;
    throw new CommandsError(doing, `“${command}” ${why}.`, outputs[`${name}-output`]);
  }
  if (!ending("broken")) throw new BuildError("Testing", "The Cage stopped before the tests were checked.");
  if (ending("broken") === "0")
    throw new CommandsError("Testing", `“${test}” passes even when every test file is broken, so it doesn't run them.`, outputs["broken-output"]);
  const { agent } = plan.arms[0]!;
  return { agent: `${agent} ${version.split(" ")[0]}` };
}

/** The agent under test runs with every permission, so a Cage that reaches further than package registries isn't used. */
async function checkLocked({ cage }: BuildPlan) {
  const rules = await cage.network();
  // The install sets the policy in network.json. The Go proxy sends its larger modules on to a bucket of its own.
  const locked = (rule: NetworkRule) => rule.action === "deny" || policy.rules.some((ours) => Bun.deepEquals(ours, rule));
  if (!rules.length || !rules.every(locked))
    throw new Error("The Cage can reach more than package registries. Limit it from your own machine, then try again.");
}

/** Does one step, and names it if it fails. */
async function step<T>(name: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof BuildError) throw error;
    throw new BuildError(name, error instanceof Error ? error.message : String(error));
  }
}

const TELLING =
  /^(\.github\/workflows\/[^/]+\.ya?ml|([^/]+\/)?(readme|contributing|makefile|justfile|package\.json|pyproject\.toml|setup\.(py|cfg)|tox\.ini|noxfile\.py|[\w-]*requirements[\w-]*\.txt|pipfile|environment\.ya?ml|go\.mod|cargo\.toml|gemfile|\.tool-versions|build\.gradle(\.kts)?|pom\.xml|composer\.json)[^/]*)$/i;
const FILE_CHARACTERS = 6000;
const ALL_CHARACTERS = 40_000;
const NAMES = 400;

/** The question for Canary's own agent: the repository's file names, and the files that say how it is built. */
async function describeRepository({ folder, files }: Copy) {
  const depth = (path: string) => path.split("/").length;
  const nearest = files.toSorted((a, b) => depth(a) - depth(b));
  let contents = "";
  for (const path of nearest.filter((path) => TELLING.test(path))) {
    const text = (await Bun.file(join(folder, path)).text()).slice(0, FILE_CHARACTERS);
    if (contents.length + text.length > ALL_CHARACTERS) break;
    contents += `--- ${path}\n${text}\n`;
  }
  return `Work out how to install this repository's dependencies and how to run all of its tests.

Answer with one JSON object and nothing else: {"install": "...", "test": "..."}

- Each is a command for POSIX sh, run in the repository's folder. They run in separate shells, so nothing exported or activated in one is there in the other.
- They must finish by themselves and exit 0 only when everything worked. Never hide a failure.
- "install" may be empty when there is nothing to install. It must include the test runner if the computer doesn't have it.
- If the project itself has to be installed, install it in place (for example "pip install -e ."), because its code will change afterwards. Don't build or bundle it unless the tests need that: a built copy would be out of date.
- "test" runs the whole test suite. Paths of test files are sometimes added after it to run only those, so prefer the test runner itself ("bun test", "python3 -m pytest") to a wrapper that takes no paths.
- The computer runs Ubuntu 26.04 as a user with sudo, with Node, npm, Bun, Python 3.14, uv, Go, Rust, Ruby, Java, make and gcc. Python packages belong in a virtual environment in the folder ".venv".
- The network reaches package registries only (npm, PyPI, the Go proxy, crates.io, nodejs.org). GitHub, apt and everything else are out of reach.

Files${files.length > NAMES ? ` (${NAMES} of ${files.length})` : ""}:
${nearest.slice(0, NAMES).join("\n")}

${contents}`;
}

function earlier(failures: { answer: string; error: BuildError }[]) {
  return failures
    .map(({ answer, error }) => `\nYou answered:\n${answer}\nThat didn't work. ${error.message}\n${error.output.slice(-3000)}\nAnswer with something else.\n`)
    .join("");
}
