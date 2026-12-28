import { expect, test } from "bun:test";
import { builds } from "./testing/fake-cage.ts";
import type { NetworkRule } from "./cage.ts";
import { GREET, perchWith, readable, tempRecords, type Setup } from "./testing/harness.ts";
import { SUBMODULE, type Repository } from "./testing/repository.ts";

const GREETER: Repository = {
  name: "owner/greeter",
  commits: [
    {
      message: "Greet the world",
      files: {
        "package.json": '{ "scripts": { "test": "bun test" } }\n',
        "greet.ts": 'export const greet = () => "hello";\n',
        "greet.test.ts": "// passes\n",
      },
    },
  ],
};
const COMMANDS = { install: "bun install", test: "bun test" };

test("the Owner names a repository, and Canary records what installs it, what tests it and the Cage's checkpoint", async () => {
  const { browser, cage } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  const text = await browser.built();
  expect(text).toContain("owner/greeter: ready");
  expect(text).toContain("Install bun install");
  expect(text).toContain("Test bun test");

  const yml = Bun.YAML.parse(await browser.canaryYml("owner/greeter")) as Record<string, string>;
  expect(yml).toMatchObject({ repository: "owner/greeter", ...COMMANDS, agent: "Claude Code 2.1.286" });
  expect(cage.log).toEqual(["restore built", "build", `checkpoint ${yml.checkpoint}`]);
});

const failing: [string, Record<string, string>, string, string][] = [
  ["the install fails", { "install-exit": "1", "install-output": "no matching version" }, "Installing failed. “bad” ended with 1.", "no matching version"],
  ["the install never ends", { "install-exit": "124" }, "Installing failed. “bad” ran out of time.", ""],
  ["the install has to be killed", { "install-exit": "137" }, "Installing failed. “bad” was killed for taking too long or too much memory.", ""],
  ["the tests fail", { "test-exit": "2", "test-output": "1 fail" }, "Testing failed. “bad” ended with 2.", "1 fail"],
  ["the tests aren't really run", { "broken-exit": "0" }, "Testing failed. “bad” passes even when every test file is broken, so it doesn't run them.", ""],
];
for (const [what, left, reason, output] of failing) {
  const bad = { install: "bad", test: "bad" };

  test(`when ${what}, Canary's own agent hears why and the next commands get a clean Cage`, async () => {
    const { browser, cage, asked } = perchWith({ repository: GREETER, proposals: [bad, COMMANDS], script: builds(left, {}) });
    await browser.askForBuild("owner/greeter");
    const text = await browser.built();
    expect(text).toContain("owner/greeter: ready");
    expect(text).toContain("Install bun install");
    expect(text).not.toContain("bad");
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain(reason);
    expect(asked[1]).toContain(output);
    expect(cage.log.slice(0, 4)).toEqual(["restore built", "build", "restore built", "build"]);
    expect(cage.log).toHaveLength(5);
  });

  test(`when ${what} every time, the Owner is told which step failed and nothing is checkpointed`, async () => {
    const { browser, cage } = perchWith({ repository: GREETER, proposals: [bad, bad, bad], script: builds(left, left, left) });
    await browser.askForBuild("owner/greeter");
    const text = await browser.built();
    expect(text).toContain("owner/greeter: couldn't be built");
    expect(text).toContain(reason);
    expect(text).toContain(output);
    expect(cage.log.filter((line) => line.startsWith("checkpoint"))).toEqual([]);
  });
}

test("an answer that can't be read counts as a try, and doesn't hide what went wrong in the Cage", async () => {
  const { browser, asked } = perchWith({ repository: GREETER, proposals: [COMMANDS, {}, { test: "" }], script: builds({ "test-exit": "1" }) });
  await browser.askForBuild("owner/greeter");
  expect(await browser.built()).toContain("Testing failed. “bun test” ended with 1.");
  expect(asked[2]).toContain("didn't answer with an install and a test command");
});

const without = (files: Record<string, string>): Repository => ({ name: "owner/greeter", commits: [{ message: "Start", files }] });
const stuck: [string, Setup, string][] = [
  ["it has no tests", { repository: without({ "greet.ts": "\n" }) }, "Testing failed. The repository has no test files."],
  ["GitHub doesn't have it", { repository: { ...GREETER, name: "owner/other" } }, "Reading the repository failed. GitHub has no repository called owner/greeter"],
  ["another upstream answers for Canary's own agent", { upstream: "DeepInfra" }, "Choosing the commands failed. deepseek/deepseek-v4.1-flash-1214 from DeepInfra answered"],
  ["the Cage has another version of the coding agent", { script: builds({ "agent-version": "2.2.0 (Claude Code)" }) }, "Checking the coding agent failed. The Cage has 2.2.0 (Claude Code), and Canary compares Claude Code 2.1.286."],
  ["the checkpoint is refused", { script: { ...builds({}), refuseCheckpoint: "checkpoint_failed" } }, "Checkpointing the Cage failed. checkpoint_failed"],
  ["the Cage stops answering", { script: { ...builds({}), hang: true }, waitSeconds: 0 }, "Running the commands in the Cage failed. The Cage didn't answer in time."],
];
for (const [what, setup, reason] of stuck) {
  test(`the build stops with a clear reason when ${what}`, async () => {
    const { browser } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: builds({}), ...setup });
    await browser.askForBuild("owner/greeter");
    const text = await browser.built();
    expect(text).toContain("owner/greeter: couldn't be built");
    expect(text).toContain(reason);
  });
}

const open: [string, NetworkRule[]][] = [
  ["everything", []],
  ["a host besides the package registries", [{ include: "package-registries" }, { domain: "github.com", action: "allow" }]],
];
for (const [what, network] of open) {
  test(`nothing runs in a Cage whose network reaches ${what}`, async () => {
    const { browser, cage, asked } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: { ...builds({}), network } });
    await browser.askForBuild("owner/greeter");
    expect(await browser.built()).toContain("The Cage can reach more than package registries");
    expect(cage.log).toEqual([]);
    expect(asked).toEqual([]);
  });
}

test("a Cage with its network denied altogether is as good as one limited to registries", async () => {
  const script = { ...builds({}), network: [{ action: "deny" }] };
  const { browser } = perchWith({ repository: GREETER, proposals: [COMMANDS], script });
  await browser.askForBuild("owner/greeter");
  expect(await browser.built()).toContain("owner/greeter: ready");
});

test("Canary's own agent is shown the files that say how the repository is built", async () => {
  const { browser, asked } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  await browser.built();
  expect(asked[0]).toContain("greet.test.ts");
  expect(asked[0]).toContain('{ "scripts": { "test": "bun test" } }');
});

test("the Cage gets the files GitHub leaves out of its tarball too", async () => {
  const files = { ".gitattributes": "*.test.ts export-ignore\n", "greet.ts": "\n", "greet.test.ts": "// passes\n", "logo.png": "\0\r\n" };
  const { browser, cage } = perchWith({ repository: without(files), proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  expect(await browser.built()).toContain("owner/greeter: ready");
  const { "repository.b64": tarball, "test-files": tests } = cage.jobs[0]!.files;
  const sent = await new Bun.Archive(Buffer.from(tarball!, "base64")).files();
  expect([...sent.keys()].map((path) => path.replace("./", "")).sort()).toEqual(Object.keys(files).sort());
  expect(tests).toBe("greet.test.ts\n");
});

test("a repository that has Windows line endings against its own rules is copied as it is", async () => {
  const files = { ".gitattributes": "* text=auto\n", "greet.ts": "one\r\ntwo\r\n", "greet.test.ts": "// passes\n" };
  const { browser } = perchWith({ repository: without(files), proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  expect(await browser.built()).toContain("owner/greeter: ready");
});

test("a submodule is an empty folder in the Cage, as in a plain clone", async () => {
  const files = { "greet.ts": "\n", "greet.test.ts": "// passes\n", "vendor/other": SUBMODULE };
  const { browser, cage } = perchWith({ repository: without(files), proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  expect(await browser.built()).toContain("owner/greeter: ready");
  const sent = await new Bun.Archive(Buffer.from(cage.jobs[0]!.files["repository.b64"]!, "base64")).files();
  expect([...sent.keys()].map((path) => path.replace("./", "")).sort()).toEqual(["greet.test.ts", "greet.ts"]);
});

test("a Run of a repository's Task starts from the checkpoint made for it", async () => {
  const task = { ...GREET, repository: "owner/greeter" };
  const { browser, cage } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: builds({}), tasks: [task] });
  const early = await browser.askForRun();
  expect(early.status).toBe(409);
  expect(readable(await early.text())).toContain("The Cage hasn't been built for owner/greeter yet");

  await browser.askForBuild("owner/greeter");
  await browser.built();
  const { checkpoint } = Bun.YAML.parse(await browser.canaryYml("owner/greeter")) as { checkpoint: string };
  cage.log = [];
  await browser.askForRun();
  expect((await browser.settled())[0]!.state).toBe("passed");
  expect(cage.log).toEqual([`restore ${checkpoint}`, "agent", "check"]);
});

test("a build that fails leaves the last one that worked in use, also after a restart", async () => {
  const records = tempRecords();
  const first = perchWith({ records, repository: GREETER, proposals: [COMMANDS], script: builds({}) });
  await first.browser.askForBuild("owner/greeter");
  await first.browser.built();
  const yml = await first.browser.canaryYml("owner/greeter");
  await first.perch.stop();

  const script = { ...builds({}), hang: true };
  const second = perchWith({ records, repository: GREETER, proposals: [COMMANDS], script });
  await second.browser.askForBuild("owner/greeter");
  await second.perch.stop();

  const { browser } = perchWith({ records });
  const text = await browser.built();
  expect(text).toContain("couldn't be built The Perch restarted during this build.");
  expect(text).toContain("Install bun install");
  expect(await browser.canaryYml("owner/greeter")).toBe(yml);
});

test("a repository is the same one however its name is capitalised, as on GitHub", async () => {
  const { browser } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  await browser.built();
  await browser.askForBuild("Owner/Greeter");
  expect((await browser.built()).match(/owner\/greeter:/gi)).toHaveLength(1);
  expect(await browser.canaryYml("OWNER/greeter")).toContain("bun install");
});

test("a build and a Run don't share the Cage", async () => {
  const { browser } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: { ...builds({}), hang: true } });
  await browser.askForBuild("owner/greeter");
  const run = await browser.askForRun();
  expect(run.status).toBe(409);
  expect(readable(await run.text())).toContain("The Cage is being built for owner/greeter");

  const other = perchWith({ repository: GREETER, script: { hang: true } });
  await other.browser.askForRun();
  const build = await other.browser.askForBuild("owner/greeter");
  expect(build.status).toBe(409);
  expect(readable(await build.text())).toContain("A run is already under way");
});

test("without GitHub or OpenRouter, the Owner gets the link that connects it", async () => {
  for (const [setup, name] of [[{ github: "missing" }, "GitHub"], [{ connected: false }, "OpenRouter"]] as [Setup, string][]) {
    const { browser, cage } = perchWith({ repository: GREETER, ...setup });
    const answer = await browser.askForBuild("owner/greeter");
    expect(answer.status).toBe(409);
    expect(await answer.text()).toContain(`<a href="https://fly.test/connectors/new?type=${name.toLowerCase()}">Connect ${name}</a>`);
    expect(cage.log).toEqual([]);
  }
});

test("a name that isn't a repository's is refused", async () => {
  const { browser } = perchWith({ repository: GREETER });
  for (const name of ["", "greeter", "owner/..", "owner/greeter/pulls"]) expect((await browser.askForBuild(name)).status).toBe(400);
});

test("a Visitor sees nothing of the Owner's repositories and can't build the Cage", async () => {
  const { browser, cage, perch } = perchWith({ repository: GREETER, proposals: [COMMANDS], script: builds({}) });
  await browser.askForBuild("owner/greeter");
  await browser.built();
  expect(await browser.home()).not.toContain("owner/greeter");
  cage.log = [];
  const body = new URLSearchParams({ repository: "owner/greeter" });
  expect((await fetch(new URL("/repositories", perch.page), { method: "POST", body })).status).toBe(404);
  expect((await fetch(new URL("/repositories/owner/greeter/canary.yml", perch.page))).status).toBe(404);
  expect(cage.log).toEqual([]);
});
