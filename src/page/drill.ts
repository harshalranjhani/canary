import { describeModel } from "../perch/arms.ts";
import { judgeDrill } from "../perch/drill.ts";
import type { Drill, DrillRun } from "../perch/records.ts";
import type { ShownTask } from "../perch/tasks.ts";
import { day, isCounted, percent, tally } from "../perch/verdict.ts";
import { canary } from "./canary.ts";
import { chart, ofRuns, square, unmade } from "./evidence.ts";
import { html } from "./html.ts";
import { drawer, shell } from "./page.ts";

/** Why a recording is played instead of a live drill. */
export const WHY_REPLAYED = {
  limit: "Visitors have used up today's live drills.",
  budget: "Too little of today's budget is left for a live one.",
  busy: "Canary is busy with other runs just now.",
  connection: "Canary can't reach the model just now.",
};
export type WhyReplayed = keyof typeof WHY_REPLAYED;

type Watched = { drill: Drill; runs: DrillRun[]; tasks: ShownTask[]; replayed: { why: WhyReplayed | null } | null };

/** A drill as it goes, or as it went. It has the first screen's shape: the canary, one sentence, and the three squares. */
export function drillPage({ drill, runs, tasks, replayed }: Watched) {
  const { baseline, plan, real, weaker, state, note } = drill;
  const found = judgeDrill(drill, runs);
  const title = (task: string) => tasks.find(({ id }) => id === task)?.title ?? task;
  const rates = plan.map((_, i) => tally(i < runs.length && runs[i]!.outcome ? runs.slice(0, i + 1).filter(isCounted) : []));
  return shell(
    "Canary: the drill",
    html`<header id="first" class="drill${state === "running" && " live"}">
${replayed && html`<p class="replay"><b>This is a replay</b> of the drill of ${day(drill.date)}, not a live one.${replayed.why && ` ${WHY_REPLAYED[replayed.why]}`}</p>`}
${canary(found.state)}
<h1>${found.sentence}</h1>
<figure>
${chart(rates, plan.map((_, i) => `After run ${i + 1}`), baseline)}
<ol>${plan.map(({ task }, i) => html`<li>${runs[i] ? square(runs[i]!, "/drill-runs") : unmade({ look: state === "running" ? "waiting" : "skipped" })}<span>${title(task)}</span></li>`)}</ol>
<figcaption>The band is ${baseline.isIn ? "the baseline" : "the pass rate so far"}, ${percent(baseline)}, from ${ofRuns(baseline)}.</figcaption>
</figure>
<p class="faint">${state === "running" ? `For now, ${describeModel(weaker)} stands in for ${describeModel(real)}.` : `${describeModel(weaker)} stood in. The real model, ${describeModel(real)}, is back.`} A drill counts towards nothing: a real verdict takes many more runs.${note && ` ${note}`}</p>
<p><a href="/">Back to the page</a></p>
</header>
${drawer}`,
  );
}
