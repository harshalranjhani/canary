import type { Arm } from "./arms.ts";
import type { Night, Run } from "./records.ts";
import type { Task } from "./tasks.ts";

export type Planned = Night["plan"][number];

type Plan = {
  tasks: Task[];
  arms: Arm[];
  /** Every Run so far: they say what the next ones will cost, and whose turn it is. */
  runs: Run[];
  /** In dollars. */
  budget: number;
};

/** How many of a Task's own Runs its next cost is judged by. */
const LATEST = 3;
/** Sums of dollars come out a hair off as fractions. */
const HAIR = 1e-9;

/** Decides which Runs a Night makes: each Task it takes is for every Arm, and those that waited longest go first. */
export function planNight({ tasks, arms, runs, budget }: Plan): Planned[] {
  const lastTurn = new Map(runs.filter((run) => run.night !== null).map((run) => [run.task, run.id]));
  const turn = (task: Task) => lastTurn.get(task.id) ?? 0;
  const plan: Planned[] = [];
  let sum = 0;
  for (const task of tasks.toSorted((a, b) => turn(a) - turn(b))) {
    const its = arms.map((arm) => ({ task: task.id, arm: arm.id }));
    const cost = likelyCost(its, arms, runs);
    if (sum + cost > budget + HAIR) continue;
    sum += cost;
    plan.push(...its);
  }
  return plan;
}

/** Whether a Night's next Run, and the others of the same Task, still fit in what is left of its budget. */
export function stillFits(rest: Planned[], arms: Arm[], runs: Run[], { id, budget }: Pick<Night, "id" | "budget">) {
  const spent = runs.reduce((sum, run) => (run.night === id ? sum + (run.cost ?? 0) : sum), 0);
  const sameTask = rest.filter(({ task }) => task === rest[0]!.task);
  return spent + likelyCost(sameTask, arms, runs) <= budget + HAIR;
}

function likelyCost(planned: Planned[], arms: Arm[], runs: Run[]) {
  return planned.reduce((sum, { task, arm }) => sum + costOfOne(task, arms.find(({ id }) => id === arm)!, runs), 0);
}

/** The dearest of the last few times, or, for a Task the Arm hasn't tried, what its Runs cost on average. */
function costOfOne(task: string, arm: Arm, runs: Run[]) {
  const costs = (of: Run[]) => of.flatMap(({ cost }) => cost ?? []);
  const made = runs.filter((run) => run.arm === arm.id && run.cause !== "ours");
  const own = costs(made.filter((run) => run.task === task)).slice(-LATEST);
  if (own.length) return Math.max(...own);
  const all = costs(made);
  return all.length ? all.reduce((a, b) => a + b) / all.length : arm.guessedCost;
}
