import { expect, setSystemTime, test } from "bun:test";
import { CURRENT, PREVIOUS } from "./arms.ts";
import { DIFF, passing, stream, type Script } from "./testing/fake-cage.ts";
import { GREET, perchWith, tempRecords } from "./testing/harness.ts";

const WAVE = { ...GREET, id: "wave", title: "Wave as well" };
const BOW = { ...GREET, id: "bow", title: "Bow to a king" };
const NOD = { ...GREET, id: "nod", title: "Nod at a friend" };
const TASKS = [GREET, WAVE, BOW, NOD];

/** A Run of the weaker model's, answered by the upstream it is pinned to. */
const weaker = (passed: boolean, cost = 0.002): Script => ({
  agent: { outputs: { stream: stream([{ provider: "Io Net", in: 100, out: 10, cost }]), diff: DIFF, exit: "0", seconds: "6.2" } },
  check: { outputs: { "target-exit": passed ? "0" : "1", "before-exit": "0" } },
});

test("the Owner makes the model worse: three quick Runs of a weaker model, and the canary goes Quiet", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  await browser.runOn("2026-12-28");
  cage.log = [];
  cage.jobs = [];
  cage.script = weaker(false);

  const { status, address } = await browser.pressDrill("owner");
  expect(status).toBe(200);
  const seen = await browser.drillOver(address);
  expect(seen).toMatchObject({ canary: "Quiet", squares: ["failed", "failed", "failed"] });
  expect(seen.text).toContain("Quiet: the pass rate fell from 100% to 0%");

  expect(cage.log).toEqual(Array(3).fill(["restore built", "agent", "check"]).flat());
  const asked = cage.jobs.map(({ env }) => env).filter((env) => env.ANTHROPIC_MODEL);
  expect(asked.map((env) => env.ANTHROPIC_MODEL)).toEqual(Array(3).fill("mistralai/mistral-nemo"));
  expect(asked.map((env) => env.CLAUDE_CODE_EXTRA_BODY)).toEqual(Array(3).fill('{"provider":{"only":["io-net/fp8"],"allow_fallbacks":false}}'));
});

test("a drill's squares fill in one at a time, and the canary goes Quiet once the rate is out of the band", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  await browser.runOn("2026-12-28");
  let [first, second] = [false, false];
  const once = (may: boolean, passed: boolean) => (may ? weaker(passed) : { ...weaker(passed), hang: true });
  // The four Runs of the Night came first.
  cage.scriptFor = (run) => (run === 4 ? once(first, true) : run === 5 ? once(second, false) : weaker(false));
  const { address } = await browser.pressDrill("owner");
  const squaresAre = async (...squares: string[]) => {
    while ((await browser.watch(address)).squares.join() !== squares.join()) await Bun.sleep(1);
    return browser.watch(address);
  };
  expect(await squaresAre("running", "waiting", "waiting")).toMatchObject({ canary: "Singing", live: true });
  first = true;
  expect(await squaresAre("passed", "running", "waiting")).toMatchObject({ canary: "Singing", live: true });
  second = true;
  expect((await browser.drillOver(address)).squares).toEqual(["passed", "failed", "failed"]);
  expect((await browser.watch(address)).canary).toBe("Quiet");
});

test("the canary keeps singing when the weaker model stays within the band", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  await browser.runOn("2026-12-28");
  cage.script = weaker(true);
  const { address } = await browser.pressDrill("owner");
  expect(await browser.drillOver(address)).toMatchObject({ canary: "Singing", squares: ["passed", "passed", "passed"] });
});

test("a drill takes the quickest Tasks the real model passes, and repeats them when there are fewer than three", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  const taking = (seconds: string, passed = true): Script => ({
    ...weaker(passed),
    agent: { outputs: { ...passing().agent!.outputs, seconds } },
  });
  cage.scriptFor = (run) => [taking("40"), taking("3", false), taking("5"), taking("20")][run] ?? weaker(false);
  await browser.runOn("2026-12-28");
  const { text } = await browser.drillOver((await browser.pressDrill("owner")).address);
  expect(text).toMatch(/Bow to a king Nod at a friend Greet by name/);
  // Twice as long as the real model took, and never less than half a minute.
  expect(cage.jobs.map(({ env }) => env.AGENT_SECONDS).filter(Boolean).slice(-3)).toEqual(["30", "40", "80"]);

  const few = perchWith({});
  await few.browser.runOn("2026-12-28");
  few.cage.script = weaker(false);
  expect((await few.browser.drillOver((await few.browser.pressDrill("owner")).address)).squares).toHaveLength(3);
});

test("a drill's Runs can be opened, and enter no grid, figure or verdict", async () => {
  const { browser, cage } = perchWith({});
  for (let day = 10; day <= 17; day++) await browser.runOn(`2026-12-${day}`);
  const before = await browser.home();
  cage.script = weaker(false);
  for (let i = 0; i < 3; i++) await browser.drillOver((await browser.pressDrill("owner")).address);
  expect(await browser.home()).toBe(before);

  const { hrefs } = await browser.watch((await browser.pressDrill("owner")).address);
  const { text } = await browser.open(hrefs[0]!);
  expect(text).toContain("mistral-nemo · via OpenRouter (Io Net)");
  expect(text).toContain("Part of a drill");
});

test("the real model is back after a drill, whether the drill finished, failed or was cut off", async () => {
  const records = tempRecords();
  const first = perchWith({ records, arms: [CURRENT, PREVIOUS] });
  await first.browser.runOn("2026-12-28");
  const modelsOfANight = async ({ browser, cage }: Pick<typeof first, "browser" | "cage">, date: string) => {
    cage.script = passing();
    cage.jobs = [];
    await browser.nightOn(date);
    return cage.jobs.flatMap(({ env }) => env.ANTHROPIC_MODEL ?? []);
  };
  const real = [CURRENT.model, PREVIOUS.model];

  first.cage.script = weaker(false);
  const finished = await first.browser.drillOver((await first.browser.pressDrill("owner")).address);
  expect(finished.text).toContain("The real model, deepseek-v4.1-flash-1214 · via OpenRouter (StepFun), is back.");
  expect(await modelsOfANight(first, "2026-12-29")).toEqual(real);

  first.cage.script = { refuseRestore: "sprite_not_running" };
  const failed = await first.browser.drillOver((await first.browser.pressDrill("owner")).address);
  expect(failed).toMatchObject({ canary: "Asleep", squares: ["ours", "ours", "ours"] });
  expect(await modelsOfANight(first, "2026-12-30")).toEqual(real);

  first.cage.script = { ...passing(), hang: true };
  const { address } = await first.browser.pressDrill("owner");
  await first.perch.stop();
  const again = perchWith({ records, arms: [CURRENT, PREVIOUS] });
  const cutOff = await again.browser.watch(new URL(new URL(address).pathname, again.perch.page).href);
  expect(cutOff).toMatchObject({ live: false, squares: ["ours", "skipped", "skipped"] });
  expect(cutOff.text).toContain("is back");
  expect(await modelsOfANight(again, "2026-12-31")).toEqual(real);
});

test("only one drill runs at a time: a second press watches the first, and a Night waits", async () => {
  const { browser, cage, perch } = perchWith({});
  await browser.runOn("2026-12-28");
  cage.script = weaker(false);
  cage.scriptFor = () => ({ ...weaker(false), hang: true });
  const [one, other] = await Promise.all([browser.pressDrill("owner"), browser.pressDrill("owner")]);
  expect(one.address).toBe(other.address);
  expect((await browser.askForNight()).status).toBe(503);
  expect(await (await fetch(new URL("/runs", perch.owner), { method: "POST" })).text()).toContain("A drill is under way");
  cage.scriptFor = null;
  await browser.drillOver(one.address);
  expect(await browser.nightOn("2026-12-29")).toContain("1 begun");
});

test("the Owner chooses the weaker model from small ones only, and the choice outlasts a restart", async () => {
  const records = tempRecords();
  const { browser, cage, perch } = perchWith({ records });
  expect(await browser.drillSettings()).toEqual({ model: "mistralai/mistral-nemo", visitors: "no" });
  expect((await browser.press("/drill-settings", { model: "anthropic/claude-opus-5.6" })).status).toBe(400);
  expect((await browser.press("/drill-settings", { model: "meta-llama/llama-3.1-8b-instruct" })).status).toBe(200);
  await browser.runOn("2026-12-28");
  await browser.drillOver((await browser.pressDrill("owner")).address);
  const { env } = cage.jobs.findLast(({ env }) => env.ANTHROPIC_MODEL)!;
  expect(env).toMatchObject({
    ANTHROPIC_MODEL: "meta-llama/llama-3.1-8b-instruct",
    CLAUDE_CODE_EXTRA_BODY: '{"provider":{"only":["groq"],"allow_fallbacks":false}}',
  });
  await perch.stop();
  const again = perchWith({ records });
  expect(await again.browser.drillSettings()).toEqual({ model: "meta-llama/llama-3.1-8b-instruct", visitors: "no" });
});

test("a Visitor can't make the model worse unless the Owner allows it", async () => {
  const { browser, cage } = perchWith({});
  await browser.runOn("2026-12-28");
  cage.log = [];
  cage.script = weaker(false);
  expect(await browser.home()).not.toContain("Make the model worse");
  expect((await browser.askForDrill("page")).status).toBe(403);
  expect(cage.log).toEqual([]);

  await browser.press("/drill-settings", { visitors: "yes" });
  const { address } = await browser.pressDrill("page");
  expect((await browser.drillOver(address)).canary).toBe("Quiet");
});

test("after five live drills in a day Visitors get a replay that says so and plays as it went, and the Owner still gets a live one", async () => {
  const { browser, cage } = perchWith({});
  await browser.runOn("2026-12-28");
  await browser.press("/drill-settings", { visitors: "yes" });
  cage.script = weaker(false);
  // Every Run takes ten seconds, so that there is something to replay.
  let clock = Date.now();
  const restore = cage.restore.bind(cage);
  cage.restore = async (checkpoint) => {
    clock += 10_000;
    setSystemTime(new Date(clock));
    return restore(checkpoint);
  };
  // The Owner's own drills don't use up the Visitors'.
  await browser.drillOver((await browser.pressDrill("owner")).address);
  for (let i = 0; i < 5; i++) expect((await browser.drillOver((await browser.pressDrill("page")).address)).text).not.toContain("replay");

  cage.log = [];
  const { address } = await browser.pressDrill("page");
  const start = await browser.watch(address);
  expect(start.text).toContain("This is a replay of the drill of 28 Dec, not a live one. Visitors have used up today's live drills.");
  expect(start).toMatchObject({ canary: "Singing", squares: ["running", "waiting", "waiting"], live: true });
  const after = async (seconds: number) => {
    setSystemTime(new Date(clock + seconds * 1000));
    return browser.watch(address);
  };
  expect(await after(15)).toMatchObject({ canary: "Quiet", squares: ["failed", "running", "waiting"], live: true });
  expect(await after(25)).toMatchObject({ canary: "Quiet", squares: ["failed", "failed", "running"], live: true });
  expect(await after(35)).toMatchObject({ canary: "Quiet", squares: ["failed", "failed", "failed"], live: false });
  expect(cage.log).toEqual([]);

  setSystemTime(new Date(clock));
  expect((await browser.drillOver((await browser.pressDrill("owner")).address)).text).not.toContain("replay");
  expect(cage.log).not.toEqual([]);

  clock = Date.parse("2026-12-29T00:10:00Z");
  setSystemTime(new Date(clock));
  expect((await browser.drillOver((await browser.pressDrill("page")).address)).text).not.toContain("replay");
});

test("once the day's Runs and drills have used up the budget Visitors get a replay, or are told there is none yet", async () => {
  const spent = perchWith({ nightlyBudget: 0.1 });
  spent.cage.script = { ...passing(), agent: { outputs: { ...passing().agent!.outputs, stream: stream([{ cost: 0.09 }]) } } };
  await spent.browser.runOn("2026-12-28");
  await spent.browser.press("/drill-settings", { visitors: "yes" });
  const none = await spent.browser.pressDrill("page");
  expect(none).toMatchObject({ status: 409 });
  expect(none.text).toContain("Too little of today's budget is left for a live one. There is no recording to play yet.");

  const { browser, cage } = perchWith({ nightlyBudget: 0.1 });
  await browser.runOn("2026-12-28");
  await browser.press("/drill-settings", { visitors: "yes" });
  // The first drill fits, and costs so much that a second doesn't.
  cage.script = weaker(false, 0.03);
  await browser.drillOver((await browser.pressDrill("page")).address);
  expect((await browser.pressDrill("page")).text).toContain(
    "This is a replay of the drill of 28 Dec, not a live one. Too little of today's budget is left for a live one.",
  );
});

test("the replay is of a drill that made the canary go Quiet, if there is one, and never of one that failed", async () => {
  const { browser, cage } = perchWith({});
  await browser.runOn("2026-12-28");
  await browser.press("/drill-settings", { visitors: "yes" });
  const drill = async (script: Script) => {
    cage.script = script;
    const { address } = await browser.pressDrill("owner");
    await browser.drillOver(address);
    return new URL(address).pathname;
  };
  const replayed = async () => {
    await browser.press("/budget", { budget: "0.01" });
    return new URL((await browser.pressDrill("page")).address).pathname;
  };
  await drill({ refuseRestore: "sprite_not_running" });
  expect(await replayed()).toBe("/drill");
  const kept = await drill(weaker(true));
  expect(await replayed()).toBe(kept);
  const quiet = await drill(weaker(false));
  await drill(weaker(true));
  expect(await replayed()).toBe(quiet);
});

test("a Visitor who comes during a Night gets a replay, and the Owner is told what is under way", async () => {
  const { browser, cage } = perchWith({});
  await browser.runOn("2026-12-28");
  await browser.press("/drill-settings", { visitors: "yes" });
  cage.script = weaker(false);
  await browser.drillOver((await browser.pressDrill("owner")).address);
  cage.script = { ...passing(), hang: true };
  await browser.askForNight();
  expect((await browser.pressDrill("page")).text).toContain("This is a replay");
  const owner = await browser.pressDrill("owner");
  expect(owner.status).toBe(409);
  expect(owner.text).toContain("A night's runs are under way");
});

test("with nothing passed yet there is nothing to make worse", async () => {
  const { browser, cage } = perchWith({});
  const { status, text } = await browser.askForDrill("owner");
  expect(status).toBe(409);
  expect(text).toContain("has to pass a task");
  expect(cage.log).toEqual([]);
});

test("without a passing Task the Owner can replay the example instead of starting an impossible drill", async () => {
  const { browser, cage, perch } = perchWith({});
  cage.script = { ...passing(), check: weaker(false).check };
  await browser.runOn("2026-12-28");
  const { html } = await browser.firstScreen("owner");
  expect(html).not.toContain("Make the model worse");
  expect(html).toContain('href="/demo"');
  const response = await fetch(new URL("/demo", perch.owner));
  expect(await response.text()).toContain("Recorded drill");
});
