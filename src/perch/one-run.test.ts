import { expect, test } from "bun:test";
import { passing, stream, type Script } from "./testing/fake-cage.ts";
import { perchWith, readable, tempRecords } from "./testing/harness.ts";

test("a Run the Owner asks for appears as a square that opens to its evidence", async () => {
  const { browser } = perchWith({ script: passing() });
  expect(await browser.squares()).toEqual([]);

  await browser.askForRun();
  const [square] = await browser.settled();
  expect(square!.state).toBe("passed");

  const { html, text } = await browser.open(square!.href);
  expect(text).toContain("greet() should take a name & say hello to it");
  expect(text).toContain("Reading <greet.ts> first.");
  expect(html).not.toContain("<greet.ts>");
  expect(text).toContain("greet.ts updated");
  expect(text).toContain('+export const greet = (name: string)');
  expect(text).toContain("2 pass");
  expect(text).toContain("7 pass");
});

test("an opened Run shows its turns, tokens, time, real cost, and what answered", async () => {
  const { browser } = perchWith({ script: passing() });
  await browser.askForRun();
  const [square] = await browser.settled();

  const { text } = await browser.open(square!.href);
  expect(text).toContain("Turns 5");
  expect(text).toContain("16,150 in, 15,872 from cache, 283 out");
  expect(text).toContain("Time 3.7 s");
  expect(text).toContain("Cost $0.00135");
  expect(text).not.toContain("0.111");
  expect(text).toContain("deepseek/deepseek-v4.1-flash-1214 from StepFun");
  expect(text).toContain("Claude Code 2.1.286 · deepseek-v4.1-flash-1214 · via OpenRouter (StepFun)");
});

const failures: [string, string, string][] = [
  ["the target tests fail", "1", "0"],
  ["a test that passed before now fails", "0", "1"],
];
for (const [what, target, before] of failures) {
  test(`a Run fails when ${what}`, async () => {
    const script = passing();
    Object.assign(script.check!.outputs!, { "target-exit": target, "before-exit": before });
    const { browser } = perchWith({ script });
    await browser.askForRun();
    expect((await browser.settled())[0]!.state).toBe("failed");
  });
}

test("the Cage is restored before every Run, and holds the commit's tests only after the agent has stopped", async () => {
  const { browser, cage } = perchWith({ script: passing() });
  await browser.askForRun();
  await browser.settled();
  await browser.askForRun();
  expect(await browser.settled()).toHaveLength(2);

  expect(cage.log).toEqual(["restore built", "agent", "check", "restore built", "agent", "check"]);
  const start = ["start/greet.ts", "start/farewell.test.ts"];
  expect(cage.seen[2]).toEqual(start);
  expect(cage.seen[3]).toEqual([...start, "work/farewell.test.ts", "work/greet.test.ts"]);
});

test("the agent is pinned to its upstream and limited in time and turns", async () => {
  const { browser, cage } = perchWith({ script: passing() });
  await browser.askForRun();
  await browser.settled();

  const { env, seconds } = cage.jobs[0]!;
  expect(Number(env.MAX_TURNS)).toBe(30);
  expect(Number(env.AGENT_SECONDS)).toBe(900);
  expect(seconds).toBeGreaterThan(900);
  expect(env.ANTHROPIC_BASE_URL).toEndWith("/openrouter");
  expect(JSON.parse(env.CLAUDE_CODE_EXTRA_BODY!)).toEqual({
    provider: { only: ["stepfun/fp8"], allow_fallbacks: false },
  });
});

test("Runs are still there after the Perch restarts", async () => {
  const records = tempRecords();
  const first = perchWith({ script: passing(), records });
  await first.browser.askForRun();
  await first.browser.settled();
  await first.perch.stop();

  const { browser } = perchWith({ script: passing(), records });
  const [square] = await browser.squares();
  expect(square!.state).toBe("passed");
  expect((await browser.open(square!.href)).text).toContain("greet.ts updated");
});

test("a Visitor sees no control and can't ask for a Run", async () => {
  const { browser, cage, perch } = perchWith({ script: passing() });
  expect(await browser.home()).not.toContain("<form method=\"post\"");
  const body = new URLSearchParams({ task: "greet-by-name", arm: "current" });
  const response = await fetch(new URL("/runs", perch.page), { method: "POST", body });
  expect(response.status).toBe(404);
  expect(await browser.squares()).toEqual([]);
  expect(cage.log).toEqual([]);
});

const agentSaid = (text: string): Script => ({
  ...passing(),
  agent: { outputs: { stream: text, diff: "", exit: "1", seconds: "0.8" } },
});
const response = { in: 100, out: 10, cost: 0.0001 };

const ours: [string, Script, string][] = [
  [
    "another upstream answered even one request",
    agentSaid(stream([response, { ...response, provider: "DeepInfra" }])),
    "StepFun, DeepInfra answered; only StepFun should have",
  ],
  [
    "another model answered",
    agentSaid(stream([{ ...response, model: "deepseek/deepseek-v4.1-flash" }])),
    "deepseek/deepseek-v4.1-flash answered; only deepseek/deepseek-v4.1-flash-1214 should have",
  ],
  [
    "the route is refused",
    agentSaid(stream([], { is_error: true, terminal_reason: "api_error", api_error_status: 404 })),
    "OpenRouter refused the request (404)",
  ],
  [
    "the agent isn't the version the page names",
    agentSaid(stream([response]).replace("2.1.286", "2.2.0")),
    "Claude Code 2.2.0 ran; the page says 2.1.286",
  ],
  [
    "the agent never starts",
    { agent: { outputs: { exit: "127", errors: "claude: not found" } } },
    "The agent never reached the model. It ended with 127: claude: not found",
  ],
  ["the restore is refused", { refuseRestore: "sprite_not_running" }, "sprite_not_running"],
  ["the check never ran", { ...passing(), check: { exit: 1, outputs: {} } }, "The tests never ran"],
  ["a job's result never comes", { hang: true }, "The Cage didn't answer in time"],
];
for (const [what, script, reason] of ours) {
  test(`a Run is Canary's own failure, not the agent's, when ${what}`, async () => {
    const { browser } = perchWith({ script, waitSeconds: script.hang ? 0 : undefined });
    await browser.askForRun();
    const [square] = await browser.settled();
    expect(square!.state).toBe("ours");
    const { text } = await browser.open(square!.href);
    expect(text).toContain("Canary's own trouble, not the agent's");
    expect(text).toContain(reason);
  });
}

test("a Run cut off by a restart is shown as Canary's own failure, and the next one can start", async () => {
  const records = tempRecords();
  const first = perchWith({ script: { hang: true }, records });
  await first.browser.askForRun();
  expect((await first.browser.squares())[0]!.state).toBe("running");
  await first.perch.stop();

  const { browser } = perchWith({ script: passing(), records });
  const [square] = await browser.squares();
  expect(square!.state).toBe("ours");
  expect((await browser.open(square!.href)).text).toContain("The Perch restarted during this run");
  await browser.askForRun();
  await browser.settled();
  expect((await browser.squares("grid")).map(({ state }) => state)).toEqual(["passed"]);
});

test("only one Run happens at a time, since there is one Cage", async () => {
  const { browser, cage } = perchWith({ script: { hang: true } });
  await browser.askForRun();
  const second = await browser.askForRun();
  expect(second.status).toBe(409);
  expect(readable(await second.text())).toContain("A run is already under way");
  expect(await browser.squares()).toHaveLength(1);
  expect(cage.log).toEqual(["restore built", "agent"]);
});

test("with OpenRouter not connected, the Owner gets the link that connects it and no Run starts", async () => {
  const { browser, cage } = perchWith({ script: passing(), connected: false });
  const answer = await browser.askForRun();
  expect(answer.status).toBe(409);
  const html = await answer.text();
  expect(readable(html)).toContain("OpenRouter isn't connected");
  expect(html).toContain('href="https://fly.test/connectors/new?type=openrouter"');
  expect(await browser.squares()).toEqual([]);
  expect(cage.log).toEqual([]);
});

test("an agent that deletes or changes an older test is still held to it", async () => {
  const { browser, cage } = perchWith({ script: passing() });
  await browser.askForRun();
  await browser.settled();
  expect(cage.jobs[1]!.files).toEqual({
    "work/farewell.test.ts": "// passes\n",
    "work/greet.test.ts": "// the commit's own test\n",
  });
});

test("the transcript shows what the agent thought, and that it ran into its turn limit", async () => {
  const script = passing();
  const thought = { type: "assistant", message: { content: [{ type: "thinking", thinking: "A name is needed." }] } };
  script.agent!.outputs!.stream =
    JSON.stringify(thought) + "\n" + stream([response], { subtype: "error_max_turns", is_error: true });
  const { browser } = perchWith({ script });
  await browser.askForRun();
  const { text } = await browser.open((await browser.settled())[0]!.href);
  expect(text).toContain("A name is needed.");
  expect(text).toContain("Stopped at the limit on turns");
});
