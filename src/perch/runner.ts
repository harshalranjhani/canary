import { join } from "node:path";
import { readAgentStream, type AgentStream, type Numbers } from "./agent-stream.ts";
import type { Arm } from "./arms.ts";
import type { Cage, Job, JobResult } from "./cage.ts";
import type { Files, Task } from "./tasks.ts";

export type Finished = {
  outcome: "passed" | "failed";
  /** "ours" when Canary's own environment failed, so the Run says nothing about the Arm. */
  cause: "ours" | null;
  /** Why, when the cause is ours. */
  note: string | null;
  numbers: Numbers;
  seconds: number | null;
  transcript: string;
  diff: string;
  testOutput: string;
};

/** What it takes to have the Cage do a job. */
export type JobPlan = {
  cage: Cage;
  pollMs: number;
  /** The longest to wait for a job, if not the job's own limit. */
  waitSeconds?: number;
  /** Ends the wait when the Perch stops. */
  signal: AbortSignal;
};

/** What a Run is made of. */
export type RunPlan = JobPlan & {
  checkpoint: string;
  task: Task;
  arm: Arm;
  /** Where the Arm's Door is, as seen from a Sprite. */
  baseUrl: string;
  /** Names this Run's jobs in the Cage. */
  name: string;
};

/** For each of the two test commands. Code that hangs its tests has failed them. */
export const TESTS_SECONDS = 5 * 60;
const scripts = join(import.meta.dir, "../cage");

/** One Arm attempts one Task once, in a Cage restored for it. */
export async function attempt(run: RunPlan): Promise<Finished> {
  const { cage, task, arm } = run;
  // Filled in as the Run goes, so that whatever was seen before trouble is kept.
  const finished: Finished = {
    outcome: "failed",
    cause: null,
    note: null,
    numbers: readAgentStream("").numbers,
    seconds: null,
    transcript: "",
    diff: "",
    testOutput: "",
  };
  try {
    await cage.restore(run.checkpoint);

    const { outputs } = await doJob(run, await agentJob(run));
    const said = readAgentStream(outputs.stream ?? "");
    finished.numbers = said.numbers;
    finished.transcript = said.transcript;
    finished.seconds = outputs.seconds ? Number(outputs.seconds) : null;
    finished.diff = outputs.diff ?? "";
    checkWhoAnswered(said, arm, outputs);

    const check = (await doJob(run, await checkJob(run))).outputs;
    finished.testOutput = [
      section(targetCheck(task), check, "target"),
      section(beforeCheck(task), check, "before"),
    ].join("\n");
    if (!check["target-exit"] || !check["before-exit"]) throw new Error("The tests never ran.");
    if (check["target-exit"].trim() === "0" && check["before-exit"].trim() === "0") finished.outcome = "passed";
    return finished;
  } catch (error) {
    return { ...finished, cause: "ours", note: error instanceof Error ? error.message : String(error) };
  }
}

/** A Run counts only if its Arm made it: that agent, that model, and that upstream for every answer. */
function checkWhoAnswered({ numbers, version, refused }: AgentStream, arm: Arm, outputs: JobResult["outputs"]) {
  if (refused) throw new Error(`${arm.door} refused the request (${refused}).`);
  if (numbers.models.length === 0) {
    const ending = `It ended with ${outputs.exit?.trim() || "no status"}: ${outputs.errors?.trim() || "no message"}`;
    throw new Error(`The agent never reached the model. ${ending}`);
  }
  if (version !== arm.version) throw new Error(`${arm.agent} ${version} ran; the page says ${arm.version}.`);
  for (const [answered, wanted] of [
    [numbers.upstreams, arm.upstream.name],
    [numbers.models, arm.model],
  ] as const) {
    if (answered.some((name) => name !== wanted))
      throw new Error(`${answered.join(", ")} answered; only ${wanted} should have.`);
  }
}

async function agentJob({ name, task, arm, baseUrl }: RunPlan): Promise<Job> {
  const { maxTurns, seconds, maxOutputTokens } = arm.settings;
  return {
    name: `${name}-agent`,
    files: under("start", task.start),
    script: await Bun.file(join(scripts, "agent.sh")).text(),
    seconds: seconds + 60,
    env: {
      REQUEST: task.request,
      AGENT_SECONDS: String(seconds),
      MAX_TURNS: String(maxTurns),
      ANTHROPIC_BASE_URL: baseUrl,
      // Not a key: the gateway holds the real one. Without a word here the agent asks for a login.
      ANTHROPIC_AUTH_TOKEN: "none",
      ANTHROPIC_API_KEY: "",
      ANTHROPIC_MODEL: arm.model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: arm.model,
      ANTHROPIC_DEFAULT_SONNET_MODEL: arm.model,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: arm.model,
      CLAUDE_CODE_SUBAGENT_MODEL: arm.model,
      CLAUDE_CODE_EXTRA_BODY: JSON.stringify({ provider: { only: [arm.upstream.pin], allow_fallbacks: false } }),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(maxOutputTokens),
      CLAUDE_CODE_MAX_RETRIES: "1",
    },
  };
}

async function checkJob({ name, task }: RunPlan): Promise<Job> {
  return {
    name: `${name}-check`,
    files: under("work", { ...olderTests(task), ...task.tests }),
    script: await Bun.file(join(scripts, "check.sh")).text(),
    seconds: 2 * TESTS_SECONDS + 60,
    env: { TESTS_SECONDS: String(TESTS_SECONDS), TARGET_CHECK: targetCheck(task), BEFORE_CHECK: beforeCheck(task) },
  };
}

/** The files of the tests that passed before, as they were: the agent may have changed or deleted them. */
function olderTests({ start, passedBefore }: Task): Files {
  // A test can be named within its file, as in "tests/test_api.py::test_get".
  const files = passedBefore.map((name) => name.replace(/^\.\//, "").split("::")[0]!);
  return Object.fromEntries(Object.entries(start).filter(([path]) => files.includes(path)));
}

const targetCheck = (task: Task) => testCommand(task, task.targetTests);
const beforeCheck = (task: Task) => testCommand(task, task.passedBefore);

function testCommand(task: Task, tests: string[]) {
  // With no names after it the command would run every test, which is not what was asked.
  if (tests.length === 0) return "true";
  return [task.testCommand, ...tests.map((name) => `'${name.replaceAll("'", `'\\''`)}'`)].join(" ");
}

function under(folder: string, files: Files): Files {
  return Object.fromEntries(Object.entries(files).map(([path, text]) => [`${folder}/${path}`, text]));
}

function section(command: string, outputs: Record<string, string>, which: string) {
  return `$ ${command}\n${outputs[`${which}-output`] ?? ""}\nexit ${outputs[`${which}-exit`]?.trim() ?? "unknown"}\n`;
}

/** Starts a job in the Cage and waits for its result. */
export async function doJob(run: JobPlan, job: Job): Promise<JobResult> {
  await run.cage.startJob(job);
  const deadline = Date.now() + (run.waitSeconds ?? job.seconds) * 1000;
  let missed = 0;
  while (Date.now() < deadline) {
    await Bun.sleep(run.pollMs);
    run.signal.throwIfAborted();
    try {
      const result = await run.cage.readResult(job.name);
      if (result) return result;
      missed = 0;
    } catch (error) {
      // The platform drops an exec now and then; the job itself carries on.
      if (++missed === 5) throw error;
    }
  }
  throw new Error("The Cage didn't answer in time.");
}
