import { expect, test } from "bun:test";
import { passing, stream, type Script } from "./testing/fake-cage.ts";
import { perchWith, type Setup } from "./testing/harness.ts";

const answered = { in: 100, out: 10, cost: 0.0001 };
const TARGET_FAILS = { "target-exit": "1", "target-output": "1 fail" };
const OTHERS_FAIL = { "before-exit": "1", "before-output": "3 fail" };
const NO_RUNNER = { "target-exit": "127", "before-exit": "127" };
const NO_CHANGE = { diff: "" };
const OUT_OF_TURNS = { stream: stream([answered], { subtype: "error_max_turns", is_error: true, num_turns: 31 }), exit: "1" };
/** Stopped from outside, the agent never writes its last line. */
const CUT_OFF = stream([answered]).trimEnd().split("\n").slice(0, -1).join("\n");

/** A Run in which everything goes right, except for what the agent and the check are told to leave instead. */
function run(agent: Record<string, string>, check: Record<string, string> = {}): Script {
  const script = passing();
  Object.assign(script.agent!.outputs!, agent);
  Object.assign(script.check!.outputs!, check);
  return script;
}

/** Asks for one Run, waits for it to end and opens it. */
async function openRun(setup: Setup) {
  const { browser, asked, cage } = perchWith(setup);
  await browser.askForRun();
  const [square] = await browser.settled();
  return { state: square!.state, asked, cage, ...(await browser.open(square!.href)) };
}

const fromFacts: [what: string, script: Script, cause: string, why: string][] = [
  ["the target tests still fail after a change", run({}, TARGET_FAILS), "wrong fix", "The agent changed code, and the task's own tests still fail."],
  ["both the target tests and older ones fail", run({}, { ...TARGET_FAILS, ...OTHERS_FAIL }), "wrong fix", "The agent changed code, and the task's own tests still fail."],
  ["the target tests pass and others now fail", run({}, OTHERS_FAIL), "broke something", "The task's own tests pass, and tests that passed before now fail."],
  ["the older tests ran, so the test runner is there, but the target tests couldn't start", run({}, { "target-exit": "127" }), "wrong fix", "The agent changed code, and the task's own tests still fail."],
  ["the agent hit its output limit", run({ stream: stream([answered], { is_error: true, terminal_reason: "api_error", api_error: "max_output_tokens" }) }, TARGET_FAILS), "ran out", "The agent was stopped at its limit of 8000 output tokens."],
  ["the agent hit its limit on turns", run(OUT_OF_TURNS, TARGET_FAILS), "ran out", "The agent was stopped at its limit of 30 turns."],
  ["the agent hit its limit on turns without a change", run({ ...OUT_OF_TURNS, ...NO_CHANGE }, TARGET_FAILS), "ran out", "The agent was stopped at its limit of 30 turns."],
  ["the agent hit its limit on time", run({ stream: CUT_OFF, exit: "124", seconds: "900.0" }, TARGET_FAILS), "ran out", "The agent was stopped at its limit of 15 minutes."],
  ["the agent had to be killed at its limit on time", run({ stream: CUT_OFF, exit: "137", seconds: "910.0" }, TARGET_FAILS), "ran out", "The agent was stopped at its limit of 15 minutes."],
  ["the agent was cut off halfway through an install", run({ stream: CUT_OFF, exit: "124", seconds: "900.0" }, NO_RUNNER), "ran out", "The agent was stopped at its limit of 15 minutes."],
];
for (const [what, script, cause, why] of fromFacts) {
  test(`a Run is filed under "${cause}" when ${what}, and no model is asked`, async () => {
    const { state, text, asked } = await openRun({ script });
    expect(state).toBe("failed");
    expect(text).toContain(`Greet by name: failed, ${cause}`);
    expect(text).toContain(why);
    expect(asked).toEqual([]);
  });
}

const UNCHANGED = run(NO_CHANGE, TARGET_FAILS);

for (const [cause, why] of [
  ["refused", "The agent declined the task."],
  ["gave up", "The agent stopped without changing anything."],
] as const) {
  test(`Canary's own agent reads the transcript of a Run that changed nothing, and files it under "${cause}"`, async () => {
    const { state, text, asked } = await openRun({ script: UNCHANGED, proposals: [{ cause }] });
    expect(state).toBe("failed");
    expect(text).toContain(`Greet by name: failed, ${cause}`);
    expect(text).toContain(why);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("greet() should take a name & say hello to it");
    expect(asked[0]).toContain("Reading <greet.ts> first.");
  });
}

test("an answer that isn't one of the two causes is asked for again", async () => {
  const { text, asked } = await openRun({ script: UNCHANGED, proposals: [{ cause: "ours" }, { cause: "refused" }] });
  expect(text).toContain("Greet by name: failed, refused");
  expect(asked).toHaveLength(2);
});

test("with no answer to be had, the Run is filed by what is known, and says so", async () => {
  const { state, text } = await openRun({ script: UNCHANGED, proposals: [{ cause: "refused" }], upstream: "DeepInfra" });
  expect(state).toBe("failed");
  expect(text).toContain("Greet by name: failed, gave up");
  expect(text).toContain("Canary couldn't find out whether the agent declined the task.");
});

const DOOR_ERROR = { is_error: true, terminal_reason: "api_error" };

test("a refusal by the model itself is the agent's, though the agent reports it as an error of the Door", async () => {
  const refusal = stream([{ ...answered, stop: "refusal" }], DOOR_ERROR);
  const { text } = await openRun({ script: run({ ...NO_CHANGE, stream: refusal, exit: "1" }, TARGET_FAILS), proposals: [{ cause: "refused" }] });
  expect(text).toContain("Greet by name: failed, refused");
});

const environment: [what: string, script: Script, why: string][] = [
  ["the Door fails after the model has answered", run({ stream: stream([answered], DOOR_ERROR) }), "OpenRouter refused the request (no status)"],
  ["the Door fails after an answer that was cut short", run({ stream: stream([{ ...answered, stop: "max_tokens" }], DOOR_ERROR) }), "OpenRouter refused the request (no status)"],
  ["the agent is killed before its limit on time", run({ stream: CUT_OFF, exit: "137", seconds: "41.0", errors: "Killed" }), "The agent broke off before it was done. It ended with 137: Killed"],
  ["the agent crashes", run({ stream: stream([answered], { subtype: "error_during_execution", is_error: true }), exit: "1" }), "The agent broke off before it was done"],
  ["the test runner isn't there", run({}, NO_RUNNER), "The test command couldn't be started."],
];
for (const [what, script, why] of environment) {
  test(`a Run is Canary's own trouble when ${what}, and no model is asked`, async () => {
    const { state, text, asked } = await openRun({ script });
    expect(state).toBe("ours");
    expect(text).toContain("Greet by name: ours");
    expect(text).toContain(why);
    expect(asked).toEqual([]);
  });
}

test("Runs that are ours are listed apart with their reason, and left out of the pass rate", async () => {
  const { browser, cage } = perchWith({ script: passing() });
  const runs = [passing(), run({}, TARGET_FAILS), run({}, NO_RUNNER), passing()];
  expect(await browser.passRate()).toBe("");
  for (const script of runs) {
    cage.script = script;
    await browser.askForRun();
    await browser.settled();
  }

  expect(await browser.passRate()).toBe("2 of 3 runs passed");
  expect((await browser.squares("grid")).map(({ state }) => state)).toEqual(["passed", "failed", "passed"]);
  const [square, ...more] = await browser.squares("ours");
  expect(more).toEqual([]);
  expect((await browser.open(square!.href)).text).toContain("Greet by name: ours");
  expect(await browser.ownTroubles()).toContain("The test command couldn't be started.");
});

test("a pass rate isn't shown when every Run was ours", async () => {
  const { browser } = perchWith({ script: { refuseRestore: "sprite_not_running" } });
  await browser.askForRun();
  await browser.settled();
  expect(await browser.passRate()).toBe("");
  expect(await browser.ownTroubles()).toContain("sprite_not_running");
});
