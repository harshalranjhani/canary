import { expect, setSystemTime, test } from "bun:test";
import { CURRENT, PREVIOUS, type Arm } from "./arms.ts";
import { passing, stream, type Script } from "./testing/fake-cage.ts";
import { GREET, perchWith, readable, tempRecords } from "./testing/harness.ts";

const THIRD: Arm = { ...CURRENT, id: "third", model: "deepseek/deepseek-v4.1-flash-0901" };
const ARMS = [CURRENT, PREVIOUS, THIRD];
const WAVE = { ...GREET, id: "wave", title: "Wave as well" };
const BOW = { ...GREET, id: "bow", title: "Bow to a king" };
const TASKS = [GREET, WAVE, BOW];

/** A Run that passes and costs so many dollars. */
const costing = (cost: number): Script => ({
  ...passing(),
  agent: { outputs: { ...passing().agent!.outputs, stream: stream([{ in: 100, out: 10, cost }]) } },
});

/** Which Tasks have a square in the first agent's grid, date by date. */
async function attempted(browser: ReturnType<typeof perchWith>["browser"]) {
  const table = await browser.rows("evidence");
  const cells = (name: string) => table.find(([first]) => first === name)!.slice(1);
  return cells("Night").map((_, i) => TASKS.filter(({ title }) => cells(title)[i] === "passed").map(({ id }) => id));
}

test("a Night has each Task attempted by each Arm, one after another, and is a new column on the page", async () => {
  const { browser, cage, checkpoints } = perchWith({ tasks: [GREET, WAVE], arms: ARMS });
  await browser.runOn("2026-12-28");
  cage.log = [];
  cage.jobs = [];
  checkpoints.length = 0;
  expect(await browser.nightOn("2026-12-29")).toBe("Night of 29 Dec: 6 runs planned within $5.00, 6 begun.");

  expect(cage.log).toEqual(Array(6).fill(["restore built", "agent", "check"]).flat());
  const models = cage.jobs.map(({ env }) => env.ANTHROPIC_MODEL).filter(Boolean);
  const each = ARMS.map(({ model }) => model);
  expect(models).toEqual([...each, ...each]);

  const rows = await browser.rows("evidence");
  expect(rows).toContainEqual(["Night", "28 Dec", "29 Dec"]);
  expect(rows.filter(([title]) => title === "Wave as well")).toEqual(Array(3).fill(["Wave as well", "passed", "passed"]));
  expect(checkpoints).toHaveLength(1);
});

test("a Night on a budget too small for every Task plans what fits, and the Tasks take turns", async () => {
  const { browser } = perchWith({ tasks: TASKS, arms: [CURRENT, PREVIOUS], nightlyBudget: 0.5, script: costing(0.1) });
  // The first Night has only a guess to plan by. It finds out what a Run costs, and stops before a third Task could go over.
  expect(await browser.nightOn("2026-12-10")).toBe("Night of 10 Dec: 6 runs planned within $0.50, 4 begun. The rest no longer fit the budget.");
  const planned = "4 runs planned within $0.50, 4 begun.";
  expect(await browser.nightOn("2026-12-11")).toBe(`Night of 11 Dec: ${planned}`);
  expect(await browser.nightOn("2026-12-12")).toBe(`Night of 12 Dec: ${planned}`);
  expect(await browser.nightOn("2026-12-13")).toBe(`Night of 13 Dec: ${planned}`);
  expect(await attempted(browser)).toEqual([
    ["greet-by-name", "wave"],
    ["greet-by-name", "bow"],
    ["wave", "bow"],
    ["greet-by-name", "wave"],
  ]);
  expect((await browser.section("how")).text).toContain("2 of the 3 tasks fit tonight, and they take turns: each has its turn about every 2 nights.");
});

test("the page says so when the budget takes more than a week over the full set, and when it fits nothing", async () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ ...GREET, id: `task-${i}`, title: `Task ${i}` }));
  const { browser } = perchWith({ tasks: many, nightlyBudget: 0.15, script: costing(0.1) });
  await browser.nightOn("2026-12-10");
  expect((await browser.section("how")).text).toContain(
    "1 of the 9 tasks fits tonight, and they take turns: each has its turn about every 9 nights. That is more than a week: a larger budget would run them all weekly.",
  );
  const poor = perchWith({ tasks: [GREET], nightlyBudget: 0.001 });
  expect(await poor.browser.nightOn("2026-12-12")).toBe("Night of 12 Dec: 0 runs planned within $0.00, 0 begun. Not one task fits this budget.");
  expect(poor.cage.log).toEqual([]);
  expect((await poor.browser.section("how")).text).toContain("No task fits this budget");
});

test("a Run stopped at its limit on time or turns is filed, and the Night carries on", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  const cutOff = (outputs: Record<string, string>): Script => ({
    agent: { outputs: { ...passing().agent!.outputs, ...outputs } },
    check: { outputs: { "target-exit": "1", "before-exit": "0" } },
  });
  const outOfTurns = stream([{ in: 100, out: 10, cost: 0.001 }], { subtype: "error_max_turns", is_error: true });
  cage.scriptFor = (run) => [cutOff({ exit: "124", seconds: "900" }), cutOff({ stream: outOfTurns, exit: "1" })][run];
  expect(await browser.nightOn("2026-12-29")).toBe("Night of 29 Dec: 3 runs planned within $5.00, 3 begun.");
  const squares = await browser.squares("grid");
  expect(squares.map(({ state }) => state)).toEqual(["failed", "failed", "passed"]);
  expect((await browser.open(squares[0]!.href)).text).toContain("failed, ran out");
  expect((await browser.open(squares[1]!.href)).text).toContain("failed, ran out");
});

test("a Run that is Canary's own trouble doesn't end the Night", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  cage.scriptFor = (run) => (run === 0 ? { refuseRestore: "sprite_not_running" } : undefined);
  expect(await browser.nightOn("2026-12-29")).toContain("3 begun.");
  expect((await browser.squares()).map(({ state }) => state).sort()).toEqual(["ours", "passed", "passed"]);
});

test("a Night cut off by a restart is shown as incomplete, and the next one runs", async () => {
  const records = tempRecords();
  const first = perchWith({ records, tasks: TASKS });
  first.cage.scriptFor = (run) => (run === 1 ? { hang: true } : undefined);
  setSystemTime(new Date("2026-12-28T02:30:00Z"));
  await first.browser.askForNight();
  while ((await first.browser.squares()).length < 2) await Bun.sleep(1);
  expect(await first.browser.lastNight()).toBe("Night of 28 Dec: 3 runs planned within $5.00, 2 begun. Under way.");
  expect(await first.browser.rows("evidence")).toContainEqual(["Bow to a king", "waiting"]);

  const again = await first.browser.askForNight();
  expect(again.status).toBe(503);
  expect(readable(await again.text())).toContain("A night's runs are under way");
  await first.perch.stop();

  const { browser } = perchWith({ records, tasks: TASKS });
  expect(await browser.lastNight()).toBe("Night of 28 Dec: 3 runs planned within $5.00, 2 begun. Incomplete. The Perch restarted during this night.");
  expect(await browser.rows("evidence")).toContainEqual(["Bow to a king", "skipped"]);

  await browser.nightOn("2026-12-29");
  const rows = await browser.rows("evidence");
  expect(rows).toContainEqual(["Night", "28 Dec not complete", "29 Dec"]);
  expect(rows).toContainEqual(["Bow to a king", "skipped", "passed"]);
});

test("a Night whose Door isn't connected is shown as incomplete, and says what is missing", async () => {
  const { browser, cage, checkpoints } = perchWith({ connected: false });
  expect(await browser.nightOn("2026-12-29")).toBe("Night of 29 Dec: 1 run planned within $5.00, 0 begun. Incomplete. OpenRouter isn't connected.");
  expect(cage.log).toEqual([]);
  expect(checkpoints).toHaveLength(1);
});

test("a Night belongs to the day it began where the Owner is", async () => {
  const { browser } = perchWith({ timeZone: "Asia/Kolkata" });
  setSystemTime(new Date("2026-12-28T21:00:00Z"));
  await browser.askForNight();
  expect(await browser.nightOver()).toContain("Night of 29 Dec");
});

test("Nights are what the canary is judged on", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS });
  for (let day = 10; day <= 17; day++) await browser.nightOn(`2026-12-${day}`);
  expect(await browser.firstScreen()).toMatchObject({ canary: "Singing", text: "No change in 1 night across 3 tasks" });
  cage.script = { ...passing(), check: { outputs: { "target-exit": "1", "before-exit": "0" } } };
  for (let day = 18; day <= 19; day++) await browser.nightOn(`2026-12-${day}`);
  expect((await browser.firstScreen()).canary).toBe("Quiet");
});

test("a Visitor can't start a Night, and with no Tasks there is none to start", async () => {
  const { browser, perch } = perchWith({});
  expect((await fetch(new URL("/nights", perch.page), { method: "POST" })).status).toBe(404);
  expect(await browser.lastNight()).toBe("");
  const empty = perchWith({ tasks: [] });
  expect((await empty.browser.askForNight()).status).toBe(409);
});

test("one Run that cost far too much holds its Task back for a week, and the others not at all", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS, arms: [CURRENT, PREVIOUS], nightlyBudget: 0.4, script: costing(0.04) });
  cage.scriptFor = (run) => (run === 0 ? costing(0.5) : undefined);
  expect(await browser.nightOn("2026-12-10")).toContain("1 begun. The rest no longer fit the budget.");
  for (let day = 11; day <= 18; day++) await browser.nightOn(`2026-12-${day}`);
  const nights = await attempted(browser);
  expect(nights[1]).toContain("wave");
  expect(nights[2]).toContain("bow");
  expect(nights.slice(1, 6).flat()).not.toContain("greet-by-name");
  expect(nights.slice(6).flat()).toContain("greet-by-name");
});

test("a Run whose cost was never learnt is taken to have cost what was expected", async () => {
  const { browser, cage } = perchWith({ tasks: TASKS, nightlyBudget: 0.3, script: costing(0.1) });
  await browser.nightOn("2026-12-10");
  cage.scriptFor = (run) => (run === 3 ? { refuseRestore: "sprite_not_running" } : run === 4 ? costing(0.15) : undefined);
  expect(await browser.nightOn("2026-12-11")).toBe("Night of 11 Dec: 3 runs planned within $0.30, 2 begun. The rest no longer fit the budget.");
});
