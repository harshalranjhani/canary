import { describe, type Arm } from "./arms.ts";
import type { Run } from "./records.ts";
import type { Task } from "./tasks.ts";

/** What a verdict needs to know of a Run that belongs to no Night. */
export type BackfillRun = Pick<Run, "task" | "arm" | "outcome" | "cause"> & { drill: boolean };
/** The same, with the date its Night began where the Owner is, as in "2026-12-30". */
export type JudgedRun = BackfillRun & { night: string };

export type Evidence = {
  /** The Runs of every Night so far. */
  runs: JudgedRun[];
  /** Tasks run many times in one go, to be an Arm's Baseline in place of its first seven Nights. */
  backfill: BackfillRun[];
  /** The Arms being watched. Runs of any other Arm are not judged. */
  arms: Arm[];
  tasks: Pick<Task, "id" | "title">[];
  /** How many Runs each Arm gets on a Night of the current plan. */
  runsPerNight: number;
};

export type Verdict = {
  state: "Singing" | "Quiet" | "Asleep";
  /** What was found, in plain words. */
  sentence: string;
  /** Tasks that passed every time in an Arm's Baseline and have failed every time since. */
  flipped: { arm: string; task: string }[];
  /** What each Arm is compared with, for the Arms whose Baseline is in. */
  baselines: ({ arm: string } & Tally)[];
  /** How many Nights a change would take to confirm; null when the plan has no Runs. */
  nightsToConfirm: number | null;
};

export const BASELINE_NIGHTS = 7;
export const RECENT_NIGHTS = 7;
const CHANCE = 0.05;
/** How far a pass rate has to move from its Baseline to count as a change. */
export const LEAST_POINTS = 10;
/** On each side, to tell a pass rate of 80% from one of 60% with reasonable confidence. */
const RUNS_TO_CONFIRM = 80;

/** Decides whether anything changed, and says so in one sentence. */
export function verdict(evidence: Evidence): Verdict {
  const comparisons = compareAll(evidence);
  return {
    ...decide(comparisons, evidence),
    flipped: comparisons.flatMap((c) => c.flipped.map((task) => ({ arm: c.arm.id, task }))),
    baselines: evidence.arms.flatMap((arm) => {
      const { baselineIsIn, baselineRuns } = split(arm, evidence);
      return baselineIsIn ? [{ arm: arm.id, ...tally(baselineRuns) }] : [];
    }),
    nightsToConfirm: evidence.runsPerNight > 0 ? Math.ceil(RUNS_TO_CONFIRM / evidence.runsPerNight) : null,
  };
}

function decide(comparisons: Comparison[], evidence: Evidence): Pick<Verdict, "state" | "sentence"> {
  if (comparisons.length === 0) return { state: "Asleep", sentence: whyAsleep(evidence) };

  // With one Arm there is nobody else to mean; with more, each clause names its own.
  const name = (c: Comparison) => (evidence.arms.length > 1 ? describe(c.arm) : null);
  const title = (id: string) => evidence.tasks.find((task) => task.id === id)?.title ?? id;
  const told = (change: Comparison["change"]) =>
    comparisons.filter((c) => c.change === change).map((c) => tellChange(c, name(c)));
  const drops = told("dropped");
  const rises = told("improved");
  const flips = comparisons
    .filter((c) => c.flipped.length > 0)
    .map((c) => tellFlipped(c.flipped.map(title), name(c)));
  const unjudged = evidence.arms.filter((arm) => !comparisons.some((c) => c.arm === arm)).map(describe);
  const rest = unjudged.length ? `; no verdict yet on ${list(unjudged)}` : "";

  if (drops.length) {
    const found = [...drops, ...flips, ...rises].join("; ");
    return { state: "Quiet", sentence: `Quiet since ${day(quietSince(evidence))}: ${found}${rest}` };
  }
  const recent = comparisons.flatMap((c) => c.recentRuns);
  const tasks = new Set(recent.map((run) => run.task)).size;
  const scope = `in ${count(nightsOf(recent).length, "night")} across ${count(tasks, "task")}`;
  const overall = rises.length ? capital(rises.join("; ")) : flips.length ? "No overall change" : "No change";
  const but = flips.length ? `, but ${flips.join("; ")}` : "";
  return { state: "Singing", sentence: `${overall} ${scope}${but}${rest}` };
}

/** Each Arm that has Runs to judge, its last Nights beside its own Baseline. */
function compareAll(evidence: Evidence) {
  return evidence.arms.flatMap((arm) => {
    const { baselineRuns, recentRuns } = split(arm, evidence);
    if (recentRuns.length === 0) return [];
    const baseline = tally(baselineRuns);
    const recent = tally(recentRuns);
    const change = changeBetween(baseline, recent);
    return [{ arm, recentRuns, baseline, recent, change, flipped: flippedTasks(baselineRuns, recentRuns) }];
  });
}

type Comparison = ReturnType<typeof compareAll>[number];
export type Tally = { passed: number; runs: number };

function split(arm: Arm, { runs, backfill, arms }: Evidence) {
  const watched = runs.filter((run) => ended(run) && arms.some(({ id }) => id === run.arm));
  const lastNights = nightsOf(watched).slice(-RECENT_NIGHTS);
  const own = watched.filter((run) => counts(run) && run.arm === arm.id);
  const filled = backfill.filter((run) => counts(run) && run.arm === arm.id);
  const firstNights = filled.length ? [] : nightsOf(own).slice(0, BASELINE_NIGHTS);
  return {
    firstNights,
    baselineIsIn: filled.length > 0 || firstNights.length === BASELINE_NIGHTS,
    baselineRuns: filled.length ? filled : own.filter((run) => firstNights.includes(run.night)),
    recentRuns: own.filter((run) => lastNights.includes(run.night) && !firstNights.includes(run.night)),
  };
}

const ended = (run: BackfillRun) => run.outcome !== null && !run.drill;
/** A Run that failed through Canary's own trouble says nothing about its Arm. */
export const isCounted = (run: Pick<Run, "outcome" | "cause">) => run.outcome !== null && run.cause !== "ours";
const counts = (run: BackfillRun) => ended(run) && isCounted(run);

const nightsOf = (runs: JudgedRun[]) => [...new Set(runs.map((run) => run.night))].sort();

export function tally(runs: Pick<Run, "outcome">[]): Tally {
  return { passed: runs.filter((run) => run.outcome === "passed").length, runs: runs.length };
}

function flippedTasks(before: BackfillRun[], now: BackfillRun[]) {
  const every = (runs: BackfillRun[], task: string, outcome: Run["outcome"]) => {
    const own = runs.filter((run) => run.task === task);
    return own.length > 0 && own.every((run) => run.outcome === outcome);
  };
  return [...new Set(now.map((run) => run.task))].filter((task) => every(before, task, "passed") && every(now, task, "failed"));
}

function changeBetween(before: Tally, now: Tally) {
  // Whole numbers: as fractions, 90% less 80% comes out a hair under 10 points.
  const gap = now.passed * before.runs - before.passed * now.runs;
  if (Math.abs(gap) * 100 < LEAST_POINTS * before.runs * now.runs) return null;
  if (fisher(before, now) >= CHANCE) return null;
  return gap < 0 ? "dropped" : "improved";
}

/** Fisher's exact test, two-sided: the chance of a split at least this uneven if nothing had changed. */
function fisher(a: Tally, b: Tally) {
  const passed = a.passed + b.passed;
  const logOfSplit = (inA: number) => logChoose(a.runs, inA) + logChoose(b.runs, passed - inA);
  const all = logChoose(a.runs + b.runs, passed);
  const seen = logOfSplit(a.passed);
  let p = 0;
  for (let inA = Math.max(0, passed - b.runs); inA <= Math.min(a.runs, passed); inA++) {
    const log = logOfSplit(inA);
    // The margin keeps in the mirror image of what was seen, which rounding could make a little likelier.
    if (log <= seen + 1e-7) p += Math.exp(log - all);
  }
  return p;
}

function logChoose(n: number, k: number) {
  let log = 0;
  for (let i = 1; i <= k; i++) log += Math.log((n - k + i) / i);
  return log;
}

/** The first of the unbroken line of Nights, up to the last, on which the canary was Quiet. */
function quietSince(evidence: Evidence) {
  const nights = nightsOf(evidence.runs);
  let since = nights.at(-1)!;
  for (const night of nights.reverse()) {
    const byThen = compareAll({ ...evidence, runs: evidence.runs.filter((run) => run.night <= night) });
    if (!byThen.some((c) => c.change === "dropped")) break;
    since = night;
  }
  return since;
}

function whyAsleep(evidence: Evidence) {
  const begun = evidence.arms.map((arm) => split(arm, evidence)).filter((s) => s.baselineRuns.length > 0);
  if (begun.length === 0) return "No runs to judge yet";
  const gathering = begun.filter((s) => !s.baselineIsIn).map((s) => s.firstNights.length);
  if (gathering.length === 0)
    return "No verdict yet: the baseline is in, but no recent night has a run to compare with it";
  const nights = Math.max(...gathering);
  return `No verdict yet: ${nights} of the first ${BASELINE_NIGHTS} nights ${nights === 1 ? "is" : "are"} in, and later nights are compared with those`;
}

function tellChange({ baseline, recent, change }: Comparison, name: string | null) {
  return `the pass rate ${name ? `of ${name} ` : ""}${change === "dropped" ? "fell" : "rose"} from ${percent(baseline)} to ${percent(recent)}`;
}

function tellFlipped(titles: string[], name: string | null) {
  const fail = titles.length === 1 ? "fails" : "fail";
  return `${list(titles.map((title) => `"${title}"`))} always passed before and now always ${fail}${name ? ` with ${name}` : ""}`;
}

const list = (things: string[]) => new Intl.ListFormat("en-GB").format(things);
export const percent = ({ passed, runs }: Tally) => `${Math.round((100 * passed) / runs)}%`;
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** A Night's date in words. */
export const day = (night: string) =>
  new Date(night).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
