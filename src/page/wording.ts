import { NOT_REPORTED } from "../perch/arms.ts";
import type { AnyRun } from "../perch/records.ts";

export const isOurs = (run: AnyRun) => run.cause === "ours";
export const look = (run: AnyRun) => (isOurs(run) ? "ours" : run.outcome ?? "running");
export const ending = (run: AnyRun) => (run.cause && !isOurs(run) ? `${run.outcome}, ${run.cause}` : look(run));
/** The model and, where the Door names one, the upstream. */
export const whoAnswered = ({ model, upstream }: Pick<AnyRun, "model" | "upstream">) => (upstream === NOT_REPORTED ? model! : `${model} from ${upstream}`);
export const when = (run: Pick<AnyRun, "startedAt">) => run.startedAt.slice(0, 16).replace("T", " ") + " UTC";

/** A Run can cost a small part of a cent, so small sums keep three figures. */
export const dollars = (sum: number) => `$${sum >= 1 || sum === 0 ? sum.toFixed(2) : sum.toPrecision(3)}`;

export function duration(seconds: number) {
  if (seconds < 59.95) return `${seconds.toFixed(1)} s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)} min ${whole % 60} s`;
}
