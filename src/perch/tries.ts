import { costOf, type Arm } from "./arms.ts";
import type { Offer, Way } from "./offers.ts";
import { HAIR, likelyCost, planNight, type Planned } from "./planner.ts";
import type { Night, Run } from "./records.ts";
import type { Task } from "./tasks.ts";
import { isCounted } from "./verdict.ts";

/** What a Run takes until there are any to go by: five times the first two real ones, which were on a very small Task. */
const FIRST_GUESS = { fresh: 0, cached: 400_000, written: 100_000, out: 7_000 };
/** Fewer bits a weight than this can cost passes, so such an upstream isn't proposed by itself. */
const GOOD_BITS = 8;

/** A way to try a model, with what it would do and cost. */
export type Try = {
  arm: Arm;
  way: Way;
  /** Its Runs, or none when not one fits what is left to spend. */
  plan: Planned[];
  /** What those may cost, in dollars, or, when there are none, what the cheapest may. */
  cost: number;
};

/** The Arm that a Night was only to try, if it was one of those. */
export const triedIn = ({ plan }: Pick<Night, "plan">, arms: Arm[]) => arms.find(({ id, tried }) => tried && id === plan[0]?.arm);

type Known = {
  /** The Arm that is watched first, whose agent and settings the tried model gets. */
  like: Arm;
  tasks: Task[];
  /** Every Run so far. */
  runs: Run[];
  /** What there is left to spend, in dollars. */
  left: number;
};

/** What trying a model would come to through each upstream, the sensible one first and the others by cost. */
export function planTries(offer: Offer, ways: Way[], known: Known): Try[] {
  const tries = ways.map((way) => planTry(offer, way, known)).sort((a, b) => a.arm.guessedCost - b.arm.guessedCost);
  const sensible =
    tries.find(({ way }) => !way.special && (way.bits ?? 0) >= GOOD_BITS) ??
    tries.find(({ way }) => !way.special && way.bits === null) ??
    tries.find(({ way }) => !way.special) ??
    tries[0];
  return sensible ? [sensible, ...tries.filter((one) => one !== sensible)] : [];
}

function planTry({ door, model, answersAs }: Offer, way: Way, { like, tasks, runs, left }: Known): Try {
  const { upstream, prices } = way;
  const id = ["tried", door, model, ...(upstream ? [upstream.pin] : [])].join(":");
  const guessedCost = costOf(usualTokens(runs, like), prices);
  // Only a router says what each answer cost.
  const arm: Arm = { ...like, id, model, answersAs, door, upstream, guessedCost, tried: true, prices: upstream ? undefined : prices };
  // Without a budget, so that costs are what they are: a Night lets a Task that is too dear have its try, but
  // here the Owner is told a price, and it has to hold.
  const unlimited = { arms: [arm], runs, budget: Infinity };
  const cost = (planned: Planned[]) => likelyCost(planned, unlimited);
  const all = planNight({ ...unlimited, tasks });
  const plan: Planned[] = [];
  for (const one of all) if (left > 0 && cost([...plan, one]) <= left + HAIR) plan.push(one);
  return { arm, way, plan, cost: plan.length ? cost(plan) : Math.min(...all.map((one) => cost([one]))) };
}

/** The tokens a Run of the watched Arm takes on average. The agent has the cache keep what it sends, so all of it counts as written there. */
function usualTokens(runs: Run[], { id }: Arm) {
  const known = runs.filter((run) => run.arm === id && isCounted(run) && run.tokensIn !== null);
  if (known.length === 0) return FIRST_GUESS;
  const average = (of: (run: Run) => number | null) => known.reduce((sum, run) => sum + (of(run) ?? 0), 0) / known.length;
  return { fresh: 0, cached: average((run) => run.tokensCached), written: average((run) => run.tokensIn), out: average((run) => run.tokensOut) };
}
