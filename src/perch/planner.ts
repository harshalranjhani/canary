import type { Arm } from "./arms.ts";
import type { Night, Run } from "./records.ts";
import type { Task } from "./tasks.ts";

export type Planned = Night["plan"][number];

/** What the cost of a Run is judged by. */
type Known = {
  arms: Arm[];
  /** Every Run so far. */
  runs: Run[];
  /** The most a Night may spend, in dollars. */
  budget: number;
};

/** How many of a Task's own Runs its next cost is judged by. */
const LATEST = 3;
/** Half a day short of a week, so that a Night a week later is past it. */
const WEEK_MS = 6.5 * 24 * 60 * 60 * 1000;
/** Sums of dollars come out a hair off as fractions. */
export const HAIR = 1e-9;

/** Decides which Runs a Night makes: each Task it takes is for every Arm, and those that waited longest go first. */
export function planNight({ tasks, ...known }: Known & { tasks: Pick<Task, "id">[] }): Planned[] {
  // A Task that only a tried model attempted has not had its turn.
  const own = known.runs.filter((run) => run.night !== null && known.arms.some(({ id }) => id === run.arm));
  const lastTurn = new Map(own.map((run) => [run.task, run.id]));
  const turn = (task: Pick<Task, "id">) => lastTurn.get(task.id) ?? 0;
  const plan: Planned[] = [];
  let sum = 0;
  for (const task of tasks.toSorted((a, b) => turn(a) - turn(b))) {
    const its = known.arms.map((arm) => ({ task: task.id, arm: arm.id }));
    const cost = likelyCost(its, known);
    if (sum + cost > known.budget + HAIR) continue;
    sum += cost;
    plan.push(...its);
  }
  return plan;
}

/** Whether a Night's next Run, and the others of the same Task, still fit in what is left of its budget. */
export function stillFits(night: Night["id"], rest: Planned[], known: Known) {
  const made = known.runs.filter((run) => run.night === night);
  // A Run lost to Canary's own trouble may have spent money that nobody saw.
  const spent = made.reduce((sum, run) => sum + (run.cost || costOfOne(run, known)), 0);
  const sameTask = rest.filter(({ task }) => task === rest[0]!.task);
  return spent + likelyCost(sameTask, known) <= known.budget + HAIR;
}

/** What some Runs may come to, in dollars. */
export function likelyCost(planned: Planned[], known: Known) {
  return planned.reduce((sum, one) => sum + costOfOne(one, known), 0);
}

/** The dearest of the last few times this week, or else what the Arm's Runs cost on average. */
function costOfOne({ task, arm }: Planned, { arms, runs, budget }: Known) {
  const paid = runs.filter((run) => run.arm === arm && run.cause !== "ours" && run.cost !== null);
  const thisWeek = paid.filter((run) => run.task === task && Date.now() - Date.parse(run.startedAt) < WEEK_MS);
  if (thisWeek.length) return Math.max(...thisWeek.slice(-LATEST).map(({ cost }) => cost!));
  if (paid.length === 0) return arms.find(({ id }) => id === arm)!.guessedCost;
  const average = paid.reduce((sum, { cost }) => sum + cost!, 0) / paid.length;
  // Other Tasks' costs can't rule this one out: it gets its try, and the Night stops if it is as dear as they were.
  return Math.min(average, budget / arms.length);
}
