import { expect, setSystemTime, test } from "bun:test";
import { CURRENT, PREVIOUS } from "./arms.ts";
import { DIFF, passing, stream, type Script } from "./testing/fake-cage.ts";
import { GREET, perchWith, readable, type Setup } from "./testing/harness.ts";

const WAVE = { ...GREET, id: "wave", title: "Wave as well" };
const QWEN = "OpenRouter:qwen/qwen4-35b-a3b-20261203";
const QWEN_ON_VENICE = "Claude Code 2.1.286 · qwen4-35b-a3b-20261203 · via OpenRouter (Venice fp8)";

/** A Run answered by the given upstream. */
const from = (provider: string | null, cost = 0.02, passed = true): Script => ({
  agent: { outputs: { stream: stream([{ provider, in: 100, out: 10, cost }]), diff: DIFF, exit: "0", seconds: "6.2" } },
  check: { outputs: { "target-exit": passed ? "0" : "1", "before-exit": "0" } },
});

/** A Perch that has had one Night, after which each Run is as `then` says. */
async function afterANight(then: Script, setup: Setup = {}) {
  const started = perchWith({ tasks: [GREET, WAVE], ...setup });
  await started.browser.nightOn("2026-12-28");
  started.cage.script = then;
  started.cage.log = [];
  started.cage.jobs = [];
  return started;
}
type Started = Awaited<ReturnType<typeof afterANight>>;

/** Goes from the Owner's page to the cost of a model, and leaves the screen there. */
async function choose({ trying }: Pick<Started, "trying">, model = QWEN) {
  await trying.open("/");
  await trying.press("Choose a model");
  await trying.press("See what it costs", (fields) => fields.set("model", model));
}

test("the Owner picks a model, sees what it will cost, and it runs on every Task at once and joins the Compared table", async () => {
  const started = await afterANight(from("Venice"));
  const { browser, cage, trying } = started;
  await choose(started);
  // By hand, from the Night's 16,150 tokens in, 15,872 from the cache and 283 out: $0.0206 a Run.
  expect(trying.choices("upstream")).toContain("Venice (venice/fp8), 8-bit: about $0.0411 for 2 tasks");
  expect(cage.log).toEqual([]);

  await trying.press("Try it");
  expect(trying.status).toBe(200);
  await browser.nightOver();
  expect(cage.log).toEqual(["restore built", "agent", "check", "restore built", "agent", "check"]);
  expect(await browser.rows("compared")).toContainEqual([QWEN_ON_VENICE, "100% 2 of 2 runs passed", "6.2 s", "$0.0200"]);
});

test("only models an agent can work with are offered, by their dated names", async () => {
  const { trying } = perchWith({});
  await trying.open("/models");
  expect(trying.choices("model")).toEqual(["claude-haiku-5.5-20261007", "deepseek-v4.1-flash-20261214", "qwen4-35b-a3b-20261203", "inkling-2-mini-20261120"]);
});

test("the cheapest upstream at 8 bits or more is proposed, and the Owner can pick any other that can serve an agent", async () => {
  const started = await afterANight(from("NextBit"));
  const { browser, cage, trying } = started;
  await choose(started);
  expect(trying.choices("upstream").map((text) => text.split(":")[0])).toEqual([
    "Venice (venice/fp8), 8-bit",
    "NextBit (nextbit/fp4), 4-bit",
    "PrimeIntellect (primeintellect/flex), 8-bit",
    "Wafer (wafer/fp8), 8-bit",
    "Loose (loose/fp4), 4-bit",
  ]);
  await trying.press("Try it", (fields) => fields.set("upstream", "nextbit/fp4"));
  await browser.nightOver();
  expect(cage.jobs[0]!.env).toMatchObject({
    ANTHROPIC_MODEL: "qwen/qwen4-35b-a3b-20261203",
    CLAUDE_CODE_SUBAGENT_MODEL: "qwen/qwen4-35b-a3b-20261203",
    CLAUDE_CODE_EXTRA_BODY: '{"provider":{"only":["nextbit/fp4"],"allow_fallbacks":false}}',
  });
  expect((await browser.section("compared")).text).toContain("via OpenRouter (NextBit fp4)");
});

test("where every upstream serves fewer than 8 bits, the cheapest at its usual speed is proposed", async () => {
  const { trying } = perchWith({});
  await choose({ trying }, "OpenRouter:thinkingmachines/inkling-2-mini-20261120");
  expect(trying.choices("upstream")[0]).toStartWith("Chutes (chutes/fp4), 4-bit");
});

test("the squares appear live, and only one thing runs at a time", async () => {
  const started = await afterANight({ ...from("Venice"), hang: true });
  const { browser, cage, trying } = started;
  await choose(started);
  await trying.press("Try it");
  expect(await browser.lastNight()).toBe("Trying qwen4-35b-a3b-20261203 · via OpenRouter (Venice fp8) on 28 Dec: 2 runs planned within $5.00, 1 begun. Under way.");
  expect((await browser.squares()).map(({ state }) => state)).toEqual(["passed", "passed", "running"]);
  expect((await browser.section("evidence")).html).toContain('class="run waiting"');
  expect((await browser.askForNight()).status).toBe(503);
  await choose(started);
  await trying.press("Try it");
  expect(trying.status).toBe(409);
  expect(trying.text).toContain("A model is being tried");
  cage.script = from("Venice");
  expect(await browser.nightOver()).toContain("2 begun");
});

test("what was spent today counts: as many Tasks as fit are run, and none when none does", async () => {
  // The Night cost $0.0027, so $0.0373 is left: room for one Run of $0.0206.
  const started = await afterANight(from("Venice", 0.03), { nightlyBudget: 0.04 });
  const { browser, cage, trying } = started;
  await choose(started);
  expect(trying.choices("upstream")).toContain("Venice (venice/fp8), 8-bit: about $0.0206 for 1 of 2 tasks");
  expect(trying.choices("upstream")).toContain("Wafer (wafer/fp8), 8-bit: about $0.411 for one task, more than is left today");
  expect(trying.text).toContain("$0.04 is left of today's budget of $0.04");
  await trying.press("Try it");
  expect(await browser.nightOver()).toContain("1 run planned within $0.04, 1 begun");

  await choose(started);
  expect(trying.text).toContain("isn't enough to try this model");
  expect(trying.html).not.toContain("Try it");
  cage.log = [];
  const body = new URLSearchParams({ model: QWEN, upstream: "venice/fp8" });
  expect((await fetch(new URL("/tries", started.perch.owner), { method: "POST", body })).status).toBe(409);
  expect(cage.log).toEqual([]);

  // Tomorrow has a budget of its own.
  setSystemTime(new Date("2026-12-29T09:00:00Z"));
  await choose(started);
  expect(trying.html).toContain("Try it");
});

test("a Task that was dear the last time doesn't keep out one that fits", async () => {
  const started = await afterANight(from("Venice", 0.99), { nightlyBudget: 5 });
  const { browser, cage, trying } = started;
  cage.scriptFor = (run) => (run === 2 ? from("Venice", 0.01) : undefined);
  await choose(started);
  await trying.press("Try it");
  await browser.nightOver();
  setSystemTime(new Date("2026-12-29T09:00:00Z"));
  await browser.press("/budget", { budget: "0.4" });
  await choose(started);
  expect(trying.choices("upstream")).toContain("Venice (venice/fp8), 8-bit: about $0.0100 for 1 of 2 tasks");
});

test("a provider's own connector that fails doesn't keep OpenRouter's models from being tried", async () => {
  const { trying } = perchWith({ anthropic: "failing" });
  await choose({ trying });
  expect(trying.choices("upstream")[0]).toStartWith("Venice");
  expect(trying.text).toContain("Anthropic answered 401 when asked for its models.");
});

test("a try stops before a Run that would go over what was left", async () => {
  const started = await afterANight(from("Venice", 0.04), { nightlyBudget: 0.05 });
  await choose(started);
  await started.trying.press("Try it");
  expect(await started.browser.nightOver()).toEndWith("2 runs planned within $0.05, 1 begun. The rest no longer fit the budget.");
});

test("an answer from another upstream, or of another model, is Canary's own trouble, and the page shows what moved", async () => {
  const started = await afterANight(from("DeepInfra"), { tasks: [GREET] });
  const { browser, cage, trying } = started;
  await choose(started);
  await trying.press("Try it");
  await browser.nightOver();
  expect(await browser.ownTroubles()).toContain("DeepInfra answered; only Venice should have.");
  expect(await browser.rows("compared")).toContainEqual([QWEN_ON_VENICE, "No runs yet", "", ""]);
  const moved = "On 28 Dec, qwen/qwen4-35b-a3b from DeepInfra answered in place of qwen/qwen4-35b-a3b from Venice. That run isn't counted.";
  expect((await browser.section("evidence")).text).toContain(moved);
  const [square] = await browser.squares("ours");
  expect((await browser.open(square!.href)).text).toContain("Answered by qwen/qwen4-35b-a3b from DeepInfra");

  // The same goes for a watched one, on a Night.
  cage.script = { ...passing(), agent: { outputs: { ...passing().agent!.outputs, stream: stream([{ model: "deepseek/other" }]) } } };
  await browser.nightOn("2026-12-29");
  expect((await browser.section("evidence")).text).toContain("On 29 Dec, deepseek/other from StepFun answered in place of deepseek/deepseek-v4.1-flash-1214 from StepFun.");
});

test("Nights, the verdict, the drill and the Song go on as if nothing had been tried", async () => {
  const started = await afterANight(from("Venice", 0.02, false), { arms: [CURRENT, PREVIOUS], deepgram: "connected" });
  const { browser, cage, trying } = started;
  const [before, song] = [await browser.firstScreen(), await browser.song()];
  await choose(started);
  await trying.press("Try it");
  await browser.nightOver();
  expect(await browser.firstScreen()).toEqual(before);
  expect(await browser.song()).toBe(song);

  cage.script = passing();
  cage.jobs = [];
  await browser.nightOn("2026-12-29");
  expect(cage.jobs.flatMap(({ env }) => env.ANTHROPIC_MODEL ?? [])).toEqual([CURRENT.model, PREVIOUS.model, CURRENT.model, PREVIOUS.model]);
});

test("a try that found a Task hard doesn't change whose turn it is at night", async () => {
  // Room for one Task a Night, at the $0.01 a Run is guessed to cost.
  const { browser, cage, trying } = perchWith({ tasks: [GREET, WAVE], nightlyBudget: 0.01 });
  cage.script = from("StepFun", 0.01);
  await browser.nightOn("2026-12-27");
  setSystemTime(new Date("2026-12-28T09:00:00Z"));
  await browser.press("/budget", { budget: "1" });
  cage.script = from("Venice", 0.001);
  await choose({ trying });
  await trying.press("Try it");
  await browser.nightOver();
  await browser.press("/budget", { budget: "0.01" });
  cage.script = from("StepFun", 0.01);
  cage.jobs = [];
  await browser.nightOn("2026-12-29");
  expect(await browser.lastNight()).toContain("1 run planned");
  expect((await browser.rows("evidence")).find(([title, ...cells]) => title === "Wave as well" && cells.length === 3)).toEqual(["Wave as well", "", "", "passed"]);
});

test("a tried model has its own earlier Runs as its Baseline", async () => {
  const started = await afterANight(from("Venice"), { tasks: [GREET] });
  const { browser, trying } = started;
  for (let day = 10; day <= 16; day++) {
    setSystemTime(new Date(`2026-12-${day}T09:00:00Z`));
    await choose(started);
    await trying.press("Try it");
    await browser.nightOver();
  }
  const { text } = await browser.section("evidence");
  expect(text).toContain(`${QWEN_ON_VENICE} Baseline 100%, from 7 of 7 runs passed`);
  expect(text).toContain("via OpenRouter (StepFun) No baseline yet");
});

test("a model behind a provider's own connector is another one, with the direct Door, and its cost is worked out", async () => {
  // At $2 a million written to the cache, $0.10 read from it and $10 out: $0.02, $0.001 and $0.01. The second
  // answer is to a request of over 100,000 tokens, five times dearer: $0.05 and $0.05.
  const answers = stream([
    { provider: null, cost: null, written: 10_000, cached: 10_000, out: 1000 },
    { provider: null, cost: null, cached: 100_000, out: 1000 },
  ]);
  const direct: Script = { ...from(null), agent: { outputs: { stream: answers, diff: DIFF, exit: "0", seconds: "6.2" } } };
  const started = await afterANight(direct, { tasks: [GREET], anthropic: true });
  const { browser, cage, trying } = started;
  await trying.open("/models");
  // OpenRouter lists no price for the other one, so its cost couldn't be shown.
  expect(trying.choices("model").slice(0, 2)).toEqual(["claude-haiku-5-5-20261007", "claude-haiku-5.5-20261007"]);
  await choose(started, "Anthropic:claude-haiku-5-5-20261007");
  // 16,150 at $2, 15,872 at $0.10 and 283 at $10 a million.
  expect(trying.text).toContain("claude-haiku-5-5-20261007 · direct from Anthropic: about $0.0367 for 1 task.");
  await trying.press("Try it");
  await browser.nightOver();
  const { env } = cage.jobs[0]!;
  expect(env.ANTHROPIC_BASE_URL).toEndWith("/anthropic");
  expect(env).not.toHaveProperty("CLAUDE_CODE_EXTRA_BODY");
  const name = "Claude Code 2.1.286 · claude-haiku-5-5-20261007 · direct from Anthropic";
  expect(await browser.rows("compared")).toContainEqual([name, "100% 1 of 1 run passed", "6.2 s", "$0.131"]);
  const run = await browser.open((await browser.squares()).at(-1)!.href);
  expect(run.text).toContain("10,000 in, 110,000 from cache, 2,000 out");
  expect(run.text).toContain("Answered by claude-haiku-5-5-20261007");
  expect(run.text).not.toContain("not reported");

  cage.script = from("Anthropic");
  await choose(started, "OpenRouter:anthropic/claude-haiku-5.5-20261007");
  await trying.press("Try it");
  await browser.nightOver();
  const names = (await browser.rows("compared")).map(([first]) => first);
  expect(names).toContain(name);
  expect(names).toContain("Claude Code 2.1.286 · claude-haiku-5.5-20261007 · via OpenRouter (Anthropic)");
});

test("what can't be tried is refused with the reason, and nothing runs", async () => {
  const { cage, connectors, perch, trying } = perchWith({});
  const ask = async (fields: Record<string, string>) => {
    const response = await fetch(new URL("/tries", perch.owner), { method: "POST", body: new URLSearchParams(fields) });
    return [response.status, readable(await response.text())] as const;
  };
  const refusals: [Record<string, string>, number, string][] = [
    [{ model: "OpenRouter:~qwen/qwen-latest", upstream: "venice/fp8" }, 400, "None of your connectors offers that model"],
    [{ model: "Anthropic:claude-haiku-5-5-20261007" }, 400, "None of your connectors offers that model"],
    [{ model: QWEN }, 400, "Pick one of the upstream providers"],
    [{ model: QWEN, upstream: "mute/fp8" }, 400, "Pick one of the upstream providers"],
    [{ model: "OpenRouter:deepseek/deepseek-v4.1-flash-20261214", upstream: "stepfun/fp8" }, 409, "Canary runs this one every night already"],
  ];
  for (const [fields, status, why] of refusals) {
    const [answered, text] = await ask(fields);
    expect(answered).toBe(status);
    expect(text).toContain(why);
  }
  connectors.openrouter = false;
  await trying.open("/models");
  expect(trying.status).toBe(409);
  expect(trying.text).toContain("OpenRouter isn't connected. Connect OpenRouter");
  expect(cage.log).toEqual([]);
});
