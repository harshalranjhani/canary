import { describe, describeModel, expected, type Arm } from "../perch/arms.ts";
import { median } from "../perch/median.ts";
import type { Planned } from "../perch/planner.ts";
import type { AnyRun, Night, Run } from "../perch/records.ts";
import type { ShownTask } from "../perch/tasks.ts";
import { triedIn } from "../perch/tries.ts";
import { BASELINE_NIGHTS, day, LEAST_POINTS, percent, tally, type Tally, type Verdict } from "../perch/verdict.ts";
import { html, type Html } from "./html.ts";
import { dollars, duration, ending, isOurs, look, when, whoAnswered } from "./wording.ts";

/** What Canary has seen, and what it makes of it. */
export type Findings = { tasks: ShownTask[]; arms: Arm[]; runs: Run[]; nights: Night[]; verdict: Verdict };

/** More of Canary's own trouble than this is folded away, so that it can't push the comparison off the page. */
const FEW = 3;

/** For each Arm, its pass rate by Night with the grid of its Tasks under it, one column a Night in both. */
export function evidence({ tasks, arms, runs, nights, verdict }: Findings) {
  const dates = [...new Set([...runs, ...nights].map(({ date }) => date))].sort();
  const notMade = nights.flatMap((night) => leftOut(night, runs));
  const ours = runs.filter(isOurs);
  const shown = arms.map((arm) => ({
    arm,
    runs: runs.filter((run) => run.arm === arm.id && !isOurs(run)),
    baseline: verdict.baselines.find((baseline) => baseline.arm === arm.id) ?? null,
  }));
  return html`<section id="evidence">
<h2>The evidence</h2>
${nights.length > 0 && lastNight(nights.at(-1)!, runs, arms)}
${runs.length === 0 && html`<p>No runs yet.</p>`}
${runs.length > 0 && html`<p class="faint">Each square is one run: an agent attempting one task once. ${
    tasks.some((task) => "withheld" in task)
      ? "Open one to see how it ended. A task from a private repository has a number for its name, and what was asked, done and printed is for the Owner only."
      : "Open one to see what it was asked, what it did and what the tests said."
  }</p>
<ul class="key"><li><span class="run passed"></span> Passed</li><li><span class="run failed"></span> Failed</li><li><span class="run running"></span> Still going</li>
${NOT_MADE.map(([kind, text]) => notMade.some((one) => one.look === kind) && html`<li><span class="run ${kind}"></span> ${text}</li>`)}
${verdict.baselines.length > 0 && html`<li><span class="swatch"></span> Within ${LEAST_POINTS} points either side of the baseline</li>`}</ul>`}
${shown.map((one) => watched({ ...one, moved: moves(one.arm, ours, dates), notMade: notMade.filter(({ arm }) => arm === one.arm.id) }, tasks, dates, nights))}
${ours.length > 0 && html`<details${ours.length <= FEW && html` open`}><summary class="trouble">Canary's own trouble: ${ours.length} ${ours.length === 1 ? "run" : "runs"} not counted</summary>
<p>These runs failed because of the computer, the network or the connection to the model, not the agent.</p>
<ol class="troubles">${ours.map((run) => oursItem(run, tasks, arms))}</ol></details>`}
</section>`;
}

/** What became of the last Night, in one line. */
function lastNight({ id, date, budget, plan, state, note }: Night, runs: Run[], arms: Arm[]) {
  const begun = runs.filter((run) => run.night === id).length;
  const tried = triedIn({ plan }, arms);
  return html`<p id="last-night"${state === "running" && html` class="under-way"`}>${tried ? `Trying ${describeModel(tried)} on ${day(date)}` : `Night of ${day(date)}`}: ${plan.length} ${plan.length === 1 ? "run" : "runs"} planned within $${budget.toFixed(2)}, ${begun} begun.${
    state === "running" ? " Under way." : state === "incomplete" ? " Incomplete." : ""
  }${note && ` ${note}`}</p>`;
}

/** Each day on which something other than an Arm's own model and upstream answered for it. */
function moves(arm: Arm, ours: Run[], dates: string[]) {
  const wanted = expected(arm);
  const strayed = ours.filter((run) => run.arm === arm.id && run.model && (run.model !== wanted.model || run.upstream !== wanted.upstream));
  return dates.flatMap((date) => {
    const its = strayed.filter((run) => run.date === date);
    const answered = [...new Set(its.map(whoAnswered))];
    return its.length ? [html`<br><span class="faint">On ${day(date)}, ${new Intl.ListFormat("en-GB").format(answered)} answered in place of ${whoAnswered(wanted)}. ${its.length === 1 ? "That run isn't" : `Those ${its.length} runs aren't`} counted.</span>`] : [];
  });
}

type NotMade = Planned & { date: string; look: "waiting" | "skipped" };
/** How each kind is told apart, and what it is called. */
const NOT_MADE = [
  ["waiting", "Planned"],
  ["skipped", "Planned, never run"],
] as const;

/** The Runs a Night planned and hasn't made. */
function leftOut({ id, date, plan, state }: Night, runs: Run[]): NotMade[] {
  const made = runs.filter((run) => run.night === id);
  return plan
    .filter(({ task, arm }) => !made.some((run) => run.task === task && run.arm === arm))
    .map((planned) => ({ ...planned, date, look: state === "running" ? "waiting" : "skipped" }));
}

type Watched = { arm: Arm; runs: Run[]; baseline: Verdict["baselines"][number] | null; notMade: NotMade[]; moved: Html[] };

function watched({ arm, runs, baseline, notMade, moved }: Watched, tasks: ShownTask[], dates: string[], nights: Night[]) {
  const byDate = dates.map((date) => ({ date, runs: runs.filter((run) => run.date === date) }));
  // A Night with no plan at all was cut short for every Arm.
  const isIts = ({ plan }: Night) => plan.length === 0 || plan.some((planned) => planned.arm === arm.id);
  const isIncomplete = (date: string) => nights.some((night) => night.date === date && night.state === "incomplete" && isIts(night));
  const rates = byDate.map((of) => tally(of.runs.filter((run) => run.outcome)));
  return html`
<figure id="${arm.id}">
<figcaption>${describe(arm)}<br><span class="faint">${baseline ? `Baseline ${percent(baseline)}, from ${ofRuns(baseline)}` : `No baseline yet: it takes ${BASELINE_NIGHTS} nights`}</span>${moved}</figcaption>
<div class="nights" tabindex="0" role="group" aria-label="Runs by night">
<table class="grid" style="--nights: ${dates.length}">
${dates.length > 0 && html`<thead><tr><th scope="col">Night</th>${dates.map((date) => html`<th scope="col">${day(date)}${isIncomplete(date) && html`<br><span>not complete</span>`}</th>`)}</tr></thead>`}
<tbody>
${dates.length > 0 && html`<tr class="chart"><td><div class="axis"><span>100%</span><span>0%</span></div></td><td colspan="${dates.length}">${chart(rates, dates.map(day), baseline)}</td></tr>
<tr class="rates"><th scope="row">Pass rate</th>${rates.map((rate) => html`<td>${rate.runs > 0 && percent(rate)}</td>`)}</tr>`}
${tasks.map((task) => html`<tr><th scope="row">${task.title}</th>${byDate.map((of) => html`<td>${of.runs.filter((run) => run.task === task.id).map((run) => square(run))}${notMade.filter((one) => one.task === task.id && one.date === of.date).map(unmade)}</td>`)}</tr>`)}
</tbody>
</table>
</div>
</figure>`;
}

const COLUMN = 52;
const HEIGHT = 112;
const MARGIN = 10;

/** The line of pass rates, with what each column is called. The figures themselves are the next row of the table. */
export function chart(rates: Tally[], columns: string[], baseline: Tally | null) {
  const width = columns.length * COLUMN;
  const y = (points: number) => MARGIN + (1 - points / 100) * (HEIGHT - 2 * MARGIN);
  const dots = rates.flatMap((rate, i) => (rate.runs ? [{ x: (i + 0.5) * COLUMN, y: y(points(rate)), i }] : []));
  const top = baseline && y(Math.min(100, points(baseline) + LEAST_POINTS));
  const bottom = baseline && y(Math.max(0, points(baseline) - LEAST_POINTS));
  return html`<svg viewBox="0 0 ${width} ${HEIGHT}" aria-hidden="true">
<path class="rule" d="M0 ${y(100)}H${width}M0 ${y(0)}H${width}"/>
${baseline && html`<rect class="band" x="0" y="${top!}" width="${width}" height="${bottom! - top!}"/><path class="level" d="M0 ${y(points(baseline))}H${width}"/>`}
<polyline class="line" points="${dots.map((dot) => `${dot.x},${dot.y}`).join(" ")}"/>
${dots.map((dot) => html`<g><title>${columns[dot.i]!}: ${percent(rates[dot.i]!)}, ${ofRuns(rates[dot.i]!)}</title><rect class="reach" x="${dot.x - COLUMN / 2}" y="0" width="${COLUMN}" height="${HEIGHT}"/><circle class="dot" cx="${dot.x}" cy="${dot.y}" r="4.5"/></g>`)}
</svg>`;
}

/** The Arms side by side, over every Run that counts. */
export function compared({ arms, runs }: Pick<Findings, "arms" | "runs">) {
  const row = (arm: Arm) => {
    const counted = runs.filter((run) => run.arm === arm.id && run.outcome && !isOurs(run));
    const seconds = median(counted.map((run) => run.seconds));
    const cost = median(counted.map((run) => run.cost));
    return html`<tr><th scope="row">${describe(arm)}</th>
<td>${counted.length ? html`<b>${percent(tally(counted))}</b> <span class="faint">${ofRuns(tally(counted))}</span>` : "No runs yet"}</td>
<td>${seconds !== null && duration(seconds)}</td>
<td>${cost !== null && dollars(cost)}</td></tr>`;
  };
  return html`<section id="compared">
<h2>Compared</h2>
<table class="compared">
<thead><tr><th scope="col">Agent, model and door</th><th scope="col">Pass rate</th><th scope="col">Median time</th><th scope="col">Median cost</th></tr></thead>
<tbody>${arms.map(row)}</tbody>
</table>
</section>`;
}

const points = ({ passed, runs }: Tally) => (100 * passed) / runs;
export const ofRuns = ({ passed, runs }: Tally) => `${passed} of ${runs} ${runs === 1 ? "run" : "runs"} passed`;

function oursItem(run: Run, tasks: ShownTask[], arms: Arm[]) {
  const task = tasks.find(({ id }) => id === run.task)!;
  const arm = arms.find(({ id }) => id === run.arm)!;
  return html`<li>${square(run)}<div>${task.title}${run.note && `: ${run.note}`}<p>${describe(arm)} · ${when(run)}</p></div></li>`;
}

export function unmade({ look }: Pick<NotMade, "look">) {
  const text = NOT_MADE.find(([one]) => one === look)![1];
  return html`<span class="run ${look}" role="img" aria-label="${text}" title="${text}"></span>`;
}

export function square(run: AnyRun, at = "/runs") {
  return html`<a class="run ${look(run)}" href="${at}/${run.id}" aria-label="Run ${run.id}: ${ending(run)}" title="${ending(run)}, ${when(run)}"></a> `;
}
