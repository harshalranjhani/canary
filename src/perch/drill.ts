import { WEAKER_MODELS, type Arm } from "./arms.ts";
import { median } from "./median.ts";
import type { Drill, DrillRun, Run } from "./records.ts";
import type { Task } from "./tasks.ts";
import { isCounted, LEAST_POINTS, percent, tally, type Verdict } from "./verdict.ts";

const RUNS = 3;
export const VISITORS_DRILLS_A_DAY = 5;
/** The least time the agent gets for a Task: a drill is watched live, so it can't take long. */
const LEAST_SECONDS = 30;

/** An Arm with its model swapped for a weaker one. The Arm itself is left as it is. */
export function weaken(real: Arm, model: string | null): Arm {
  const weaker = WEAKER_MODELS.find((one) => one.model === model) ?? WEAKER_MODELS[0];
  return { ...real, ...weaker, id: "weaker" };
}

/**
 * The quickest Tasks among those the real model usually passes, so that failing them means something.
 * With fewer than three, they are attempted again. Empty when the model passes none.
 */
export function planDrill(tasks: Task[], arm: Arm, runs: Run[]): Drill["plan"] {
  const quickest = tasks
    .flatMap(({ id }) => {
      const its = runs.filter((run) => run.task === id && run.arm === arm.id && isCounted(run));
      const passed = its.filter((run) => run.outcome === "passed");
      return passed.length * 2 > its.length ? [{ task: id, usual: median(passed.map((run) => run.seconds)) ?? LEAST_SECONDS }] : [];
    })
    .sort((a, b) => a.usual - b.usual)
    // Twice what the real model takes, so that the weaker one isn't failed for a time limit the other would miss too.
    .map(({ task, usual }) => ({ task, seconds: Math.min(arm.settings.seconds, Math.max(LEAST_SECONDS, Math.ceil(2 * usual))) }));
  if (quickest.length === 0) return [];
  return Array.from({ length: RUNS }, (_, i) => quickest[i % Math.min(RUNS, quickest.length)]!);
}

/** What the weaker model's pass rate is held against. */
export function drillBaseline(arm: Arm, { baselines }: Verdict, runs: Run[]): Drill["baseline"] {
  const settled = baselines.find((baseline) => baseline.arm === arm.id);
  if (settled) return { passed: settled.passed, runs: settled.runs, isIn: true };
  return { ...tally(runs.filter((run) => run.arm === arm.id && isCounted(run))), isIn: false };
}

/** Why a Visitor can't have a live drill now, if that is so. */
export function visitorsLimit(today: { runs: Run[]; drills: Drill[]; drillRuns: DrillRun[] }, next: Arm, arms: Arm[], budget: number) {
  if (today.drills.filter((drill) => drill.askedBy === "Visitor").length >= VISITORS_DRILLS_A_DAY) return "limit";
  // A Run lost to Canary's own trouble may have spent money that nobody saw.
  const onRuns = today.runs.map((run) => run.cost || (arms.find(({ id }) => id === run.arm)?.guessedCost ?? 0));
  const onDrills = today.drillRuns.map((run) => run.cost || next.guessedCost);
  const spent = [...onRuns, ...onDrills].reduce((sum, cost) => sum + cost, 0);
  return spent + RUNS * next.guessedCost > budget ? "budget" : null;
}

/** What the canary does in a drill. Three Runs are far too few for a real verdict, so leaving the band is enough here. */
export function judgeDrill({ baseline, state }: Drill, runs: DrillRun[]): Pick<Verdict, "state" | "sentence"> {
  const now = tally(runs.filter(isCounted));
  if (now.runs === 0)
    return state === "running"
      ? { state: "Singing", sentence: "The model has been swapped for a weaker one" }
      : { state: "Asleep", sentence: "The drill didn't work out: it has no run to judge" };
  const fell = (100 * baseline.passed) / baseline.runs - (100 * now.passed) / now.runs;
  if (fell > LEAST_POINTS) return { state: "Quiet", sentence: `Quiet: the pass rate fell from ${percent(baseline)} to ${percent(now)}` };
  return { state: "Singing", sentence: `Still singing: the weaker model passed ${now.passed} of ${now.runs} ${now.runs === 1 ? "run" : "runs"}` };
}

/** A drill as it was so long after it began, which is what a replay shows. */
export function asItWas(drill: Drill, runs: DrillRun[], elapsedMs: number): { drill: Drill; runs: DrillRun[] } {
  const now = Date.parse(drill.startedAt) + elapsedMs;
  const ahead = (time: string | null) => time !== null && Date.parse(time) > now;
  return {
    drill: ahead(drill.endedAt) ? { ...drill, state: "running" } : drill,
    runs: runs.filter((run) => !ahead(run.startedAt)).map((run) => (ahead(run.endedAt) ? { ...run, outcome: null, cause: null } : run)),
  };
}
