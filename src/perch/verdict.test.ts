import { expect, test } from "bun:test";
import { CURRENT, type Arm } from "./arms.ts";
import { verdict, type BackfillRun, type JudgedRun } from "./verdict.ts";

const OLDER: Arm = { ...CURRENT, id: "older", model: "deepseek/deepseek-v4-flash-1003" };
const NAMED = "Claude Code 2.1.286 · deepseek-v4.1-flash-1214 · via OpenRouter (StepFun)";
const OLDER_NAMED = "Claude Code 2.1.286 · deepseek-v4-flash-1003 · via OpenRouter (StepFun)";
const tasks = ["Alpha", "Beta", "Gamma"].map((title) => ({ id: title.toLowerCase(), title }));

const ENDINGS: Record<string, Pick<JudgedRun, "outcome" | "cause" | "drill">> = {
  p: { outcome: "passed", cause: null, drill: false },
  f: { outcome: "failed", cause: null, drill: false },
  o: { outcome: "failed", cause: "ours", drill: false },
  d: { outcome: "failed", cause: null, drill: true },
  r: { outcome: null, cause: null, drill: false },
};

/** Runs by Task, a letter each: passed, failed, ours, drill (failed), or still running. */
type Endings = { alpha?: string; beta?: string; gamma?: string; retired?: string };

const runs = (endings: Endings, arm = "current") =>
  Object.entries(endings).flatMap(([task, letters]) => [...letters].map((letter) => ({ task, arm, ...ENDINGS[letter]! })));

/** The same Runs on each of the Nights from one to another. The first Night is 20 December. */
function nights(from: number, to: number, endings: Endings, arm?: string): JudgedRun[] {
  const days = Array.from({ length: to - from + 1 }, (_, i) => new Date(Date.UTC(2026, 11, 19 + from + i)));
  return days.flatMap((day) => runs(endings, arm).map((run) => ({ ...run, night: day.toISOString().slice(0, 10) })));
}

const some = (passed: number, failed: number) => "p".repeat(passed) + "f".repeat(failed);

type Given = { runs?: JudgedRun[]; backfill?: BackfillRun[]; arms?: Arm[]; runsPerNight?: number };
const judge = ({ runs = [], backfill = [], arms = [CURRENT], runsPerNight = 10 }: Given) =>
  verdict({ runs, backfill, arms, tasks, runsPerNight });

const cases: [what: string, given: Given, state: string, sentence: string][] = [
  ["there are no Runs at all", {}, "Asleep", "No runs to judge yet"],
  [
    "every Run was ours, a drill, or is still going",
    { runs: nights(1, 9, { alpha: "odr" }), backfill: runs({ alpha: "odr" }) },
    "Asleep",
    "No runs to judge yet",
  ],
  [
    "the first seven Nights are still being gathered",
    { runs: nights(1, 3, { alpha: "p" }) },
    "Asleep",
    "No verdict yet: 3 of the first 7 nights are in, and later nights are compared with those",
  ],
  [
    "the first seven Nights are in and nothing has followed",
    { runs: nights(1, 7, { alpha: "p" }) },
    "Asleep",
    "No verdict yet: the baseline is in, but no recent night has a run to compare with it",
  ],
  [
    "there is only a backfill",
    { backfill: runs({ alpha: "ppp" }) },
    "Asleep",
    "No verdict yet: the baseline is in, but no recent night has a run to compare with it",
  ],
  [
    "the last Nights match the Baseline",
    { backfill: runs({ alpha: "ppp", beta: "ppf" }), runs: nights(1, 5, { alpha: "p", beta: "p" }) },
    "Singing",
    "No change in 5 nights across 2 tasks",
  ],
  // The p-values here are exact, worked out apart from the code under test.
  [
    "a fall of 10 points could be chance (90 of 100 to 80 of 100, p = 0.073)",
    { backfill: runs({ alpha: some(90, 10) }), runs: nights(1, 1, { alpha: some(80, 20) }) },
    "Singing",
    "No change in 1 night across 1 task",
  ],
  [
    "a fall is only just unlikely to be chance (90 of 100 to 79 of 100, p = 0.049)",
    { backfill: runs({ alpha: some(90, 10) }), runs: nights(1, 1, { alpha: some(79, 21) }) },
    "Quiet",
    "Quiet since 20 Dec: the pass rate fell from 90% to 79%",
  ],
  [
    "a fall is unlikely to be chance but just under 10 points (180 of 200 to 161 of 200, p = 0.011)",
    { backfill: runs({ alpha: some(180, 20) }), runs: nights(1, 1, { alpha: some(161, 39) }) },
    "Singing",
    "No change in 1 night across 1 task",
  ],
  [
    "a fall is unlikely to be chance and exactly 10 points (180 of 200 to 160 of 200, p = 0.007)",
    { backfill: runs({ alpha: some(180, 20) }), runs: nights(1, 1, { alpha: some(160, 40) }) },
    "Quiet",
    "Quiet since 20 Dec: the pass rate fell from 90% to 80%",
  ],
  [
    "a few Runs are far below a larger Baseline, but not far enough (63 of 70 to 7 of 10, p = 0.106)",
    { backfill: runs({ alpha: some(63, 7) }), runs: nights(1, 1, { alpha: some(7, 3) }) },
    "Singing",
    "No change in 1 night across 1 task",
  ],
  [
    "a few Runs are far enough below a larger Baseline (63 of 70 to 6 of 10, p = 0.027)",
    { backfill: runs({ alpha: some(63, 7) }), runs: nights(1, 1, { alpha: some(6, 4) }) },
    "Quiet",
    "Quiet since 20 Dec: the pass rate fell from 90% to 60%",
  ],
  [
    "the pass rate rose, and says so",
    { backfill: runs({ alpha: some(5, 5), beta: some(5, 5) }), runs: nights(1, 4, { alpha: "ppp", beta: "ppf" }) },
    "Singing",
    "The pass rate rose from 50% to 83% in 4 nights across 2 tasks",
  ],
  [
    "Runs that were ours, drills or still going are all that went wrong",
    { backfill: runs({ alpha: some(10, 0) }), runs: nights(1, 3, { alpha: "ppoooooddddddrrr" }) },
    "Singing",
    "No change in 3 nights across 1 task",
  ],
  [
    "the drop is measured against the first seven Nights",
    { runs: [...nights(1, 7, { alpha: "ppppf" }), ...nights(8, 9, { alpha: "pffff" })] },
    "Quiet",
    "Quiet since 27 Dec: the pass rate fell from 80% to 20%",
  ],
  [
    "a drop is more than seven Nights old and has since recovered",
    { backfill: runs({ alpha: some(10, 0) }), runs: [...nights(1, 7, { alpha: "pf" }), ...nights(8, 14, { alpha: "pp" })] },
    "Singing",
    "No change in 7 nights across 1 task",
  ],
  [
    // On the 23rd it was 10 of 10 to 7 of 11, p = 0.09: not yet.
    "the canary has been Quiet for longer than seven Nights",
    { backfill: runs({ alpha: some(10, 0) }), runs: [...nights(1, 3, { alpha: "pp" }), ...nights(4, 15, { alpha: "pffff" })] },
    "Quiet",
    "Quiet since 24 Dec: the pass rate fell from 100% to 20%",
  ],
  [
    "a Task flipped while the overall rate stood still",
    {
      backfill: runs({ alpha: "ppp", beta: "fff", gamma: "ppf" }),
      runs: nights(1, 3, { alpha: "f", beta: "p", gamma: "p" }),
    },
    "Singing",
    'No overall change in 3 nights across 3 tasks, but "Alpha" always passed before and now always fails',
  ],
  [
    "a Task that always passed has passed once since, or one that now always fails had failed before",
    { backfill: runs({ alpha: "pppp", beta: "pppf" }), runs: nights(1, 1, { alpha: "pf", beta: "f", gamma: "f" }) },
    "Singing",
    "No change in 1 night across 3 tasks",
  ],
  [
    "the only failures of a Task that always passed are ours",
    { backfill: runs({ alpha: "pppo", beta: "p" }), runs: nights(1, 2, { alpha: "o", beta: "p" }) },
    "Singing",
    "No change in 2 nights across 1 task",
  ],
  [
    "a drop comes with flipped Tasks",
    {
      backfill: runs({ alpha: some(5, 0), beta: some(5, 0), gamma: some(5, 0) }),
      runs: nights(1, 3, { alpha: "f", beta: "f", gamma: "p" }),
    },
    "Quiet",
    'Quiet since 20 Dec: the pass rate fell from 100% to 33%; "Alpha" and "Beta" always passed before and now always fail',
  ],
  [
    "one of two Arms dropped and the other improved",
    {
      arms: [CURRENT, OLDER],
      backfill: [...runs({ alpha: some(18, 2) }), ...runs({ alpha: some(10, 10) }, "older")],
      runs: [...nights(1, 2, { alpha: some(4, 6) }), ...nights(1, 2, { alpha: some(9, 1) }, "older")],
    },
    "Quiet",
    `Quiet since 20 Dec: the pass rate of ${NAMED} fell from 90% to 40%; the pass rate of ${OLDER_NAMED} rose from 50% to 90%`,
  ],
  [
    "one of two Arms improved, and a Task flipped for the other",
    {
      arms: [CURRENT, OLDER],
      backfill: [...runs({ alpha: "pp", beta: "ff" }), ...runs({ alpha: some(10, 10) }, "older")],
      runs: [...nights(1, 2, { alpha: "f", beta: "p" }), ...nights(1, 2, { alpha: some(9, 1) }, "older")],
    },
    "Singing",
    `The pass rate of ${OLDER_NAMED} rose from 50% to 90% in 2 nights across 2 tasks, but "Alpha" always passed before and now always fails with ${NAMED}`,
  ],
  [
    "an Arm is compared with its own Baseline, never another's",
    {
      arms: [CURRENT, OLDER],
      backfill: [...runs({ alpha: some(20, 0) }), ...runs({ alpha: some(5, 15) }, "older")],
      runs: [...nights(1, 1, { alpha: some(20, 0) }), ...nights(1, 1, { alpha: some(5, 15) }, "older")],
    },
    "Singing",
    "No change in 1 night across 1 task",
  ],
  [
    "the Arm that dropped is no longer watched",
    { arms: [OLDER], backfill: runs({ alpha: some(20, 0) }), runs: nights(1, 7, { alpha: "f" }) },
    "Asleep",
    "No runs to judge yet",
  ],
  [
    "the very first Night is in",
    { runs: nights(1, 1, { alpha: "p" }) },
    "Asleep",
    "No verdict yet: 1 of the first 7 nights is in, and later nights are compared with those",
  ],
  [
    "one Arm has only a backfill and the other is still gathering its first seven Nights",
    { arms: [CURRENT, OLDER], backfill: runs({ alpha: "pp" }), runs: nights(1, 3, { alpha: "p" }, "older") },
    "Asleep",
    "No verdict yet: 3 of the first 7 nights are in, and later nights are compared with those",
  ],
  [
    "one Arm has not changed and there is nothing to judge the other by",
    {
      arms: [CURRENT, OLDER],
      backfill: runs({ alpha: "pp" }),
      runs: [...nights(1, 3, { alpha: "p" }), ...nights(1, 3, { alpha: "p" }, "older")],
    },
    "Singing",
    `No change in 3 nights across 1 task; no verdict yet on ${OLDER_NAMED}`,
  ],
  [
    "a flipped Task is no longer in use, so it has no title",
    { backfill: runs({ retired: "pp", alpha: "f" }), runs: nights(1, 2, { retired: "f", alpha: "p" }) },
    "Singing",
    'No overall change in 2 nights across 2 tasks, but "retired" always passed before and now always fails',
  ],
];

for (const [what, given, state, sentence] of cases) {
  test(`${state} when ${what}`, () => {
    const found = judge(given);
    expect(found.sentence).toBe(sentence);
    expect(found.state).toBe(state as typeof found.state);
  });
}

test("a flipped Task is given with the Arm it flipped for", () => {
  const { flipped } = judge({
    arms: [CURRENT, OLDER],
    backfill: [...runs({ alpha: "pp", beta: "pp" }), ...runs({ alpha: "pp", beta: "pp" }, "older")],
    runs: [...nights(1, 2, { alpha: "f", beta: "p" }), ...nights(1, 2, { alpha: "p", beta: "p" }, "older")],
  });
  expect(flipped).toEqual([{ arm: "current", task: "alpha" }]);
});

test("each Arm's Baseline is given once it is in, without the Runs that don't count", () => {
  const { baselines } = judge({
    arms: [CURRENT, OLDER],
    runs: [...nights(1, 8, { alpha: "pfod" }), ...nights(1, 6, { alpha: "p" }, "older")],
  });
  expect(baselines).toEqual([{ arm: "current", passed: 7, runs: 14 }]);
});

test("a backfill is the Baseline as soon as it is there", () => {
  expect(judge({ backfill: runs({ alpha: "pppf" }) }).baselines).toEqual([{ arm: "current", passed: 3, runs: 4 }]);
});

// The first two are the spec's own: about 80 Runs on each side to tell 80% from 60%.
const plans: [runsPerNight: number, nights: number | null][] = [
  [30, 3],
  [8, 10],
  [80, 1],
  [200, 1],
  [0, null],
];
for (const [runsPerNight, expected] of plans) {
  test(`with ${runsPerNight} Runs a Night a change takes ${expected ?? "no number of"} Nights to confirm`, () => {
    expect(judge({ runsPerNight }).nightsToConfirm).toBe(expected);
  });
}
