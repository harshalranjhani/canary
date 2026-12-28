import { describe, type Arm } from "../perch/arms.ts";
import { nightOf, type Run } from "../perch/records.ts";
import type { Task } from "../perch/tasks.ts";
import { BASELINE_NIGHTS, day, LEAST_POINTS, percent, tally, type Tally, type Verdict } from "../perch/verdict.ts";
import { html } from "./html.ts";
import { dollars, duration, ending, isOurs, look, when } from "./wording.ts";

/** What Canary has seen, and what it makes of it. */
export type Findings = { tasks: Task[]; arms: Arm[]; runs: Run[]; verdict: Verdict };

/** More of Canary's own trouble than this is folded away, so that it can't push the comparison off the page. */
const FEW = 3;

/** For each Arm, its pass rate by Night with the grid of its Tasks under it, one column a Night in both. */
export function evidence({ tasks, arms, runs, verdict }: Findings, controls: boolean) {
  const nights = [...new Set(runs.map(nightOf))].sort();
  const ours = runs.filter(isOurs);
  const shown = arms.map((arm) => ({
    arm,
    runs: runs.filter((run) => run.arm === arm.id && !isOurs(run)),
    baseline: verdict.baselines.find((baseline) => baseline.arm === arm.id) ?? null,
  }));
  return html`<section id="evidence">
<h2>The evidence</h2>
${runs.length === 0 && html`<p>No runs yet.</p>`}
${runs.length > 0 && html`<p class="faint">Each square is one run: an agent attempting one task once. Open one to see what it was asked, what it did and what the tests said.</p>
<ul class="key"><li><span class="run passed"></span> Passed</li><li><span class="run failed"></span> Failed</li><li><span class="run running"></span> Still going</li>
${verdict.baselines.length > 0 && html`<li><span class="swatch"></span> Within ${LEAST_POINTS} points either side of the baseline</li>`}</ul>`}
${shown.map((one) => watched(one, tasks, nights, controls))}
${ours.length > 0 && html`<details${ours.length <= FEW && html` open`}><summary class="trouble">Canary's own trouble: ${ours.length} ${ours.length === 1 ? "run" : "runs"} not counted</summary>
<p>These runs failed because of the computer, the network or the connection to the model, not the agent.</p>
<ol class="troubles">${ours.map((run) => oursItem(run, tasks, arms))}</ol></details>`}
</section>`;
}

type Watched = { arm: Arm; runs: Run[]; baseline: Verdict["baselines"][number] | null };

function watched({ arm, runs, baseline }: Watched, tasks: Task[], nights: string[], controls: boolean) {
  const byNight = nights.map((night) => runs.filter((run) => nightOf(run) === night));
  const rates = byNight.map((of) => tally(of.filter((run) => run.outcome)));
  return html`
<figure>
<figcaption>${describe(arm)}<br><span class="faint">${baseline ? `Baseline ${percent(baseline)}, from ${ofRuns(baseline)}` : `No baseline yet: it takes ${BASELINE_NIGHTS} nights`}</span></figcaption>
<div class="nights" tabindex="0" role="group" aria-label="Runs by night">
<table class="grid" style="--nights: ${nights.length}">
${nights.length > 0 && html`<thead><tr><th scope="col">Night</th>${nights.map((night) => html`<th scope="col">${day(night)}</th>`)}${controls && html`<td></td>`}</tr></thead>`}
<tbody>
${nights.length > 0 && html`<tr class="chart"><td><div class="axis"><span>100%</span><span>0%</span></div></td><td colspan="${nights.length}">${chart(rates, nights, baseline)}</td>${controls && html`<td></td>`}</tr>
<tr class="rates"><th scope="row">Pass rate</th>${rates.map((rate) => html`<td>${rate.runs > 0 && percent(rate)}</td>`)}${controls && html`<td></td>`}</tr>`}
${tasks.map((task) => html`<tr><th scope="row">${task.title}</th>${byNight.map((of) => html`<td>${of.filter((run) => run.task === task.id).map(square)}</td>`)}
${controls && html`<td><form method="post" action="/runs"><input type="hidden" name="task" value="${task.id}"><input type="hidden" name="arm" value="${arm.id}"><button>Run now</button></form></td>`}</tr>`)}
</tbody>
</table>
</div>
</figure>`;
}

const COLUMN = 52;
const HEIGHT = 112;
const MARGIN = 10;

/** The line of pass rates. The figures themselves are the next row of the table. */
function chart(rates: Tally[], nights: string[], baseline: Tally | null) {
  const width = nights.length * COLUMN;
  const y = (points: number) => MARGIN + (1 - points / 100) * (HEIGHT - 2 * MARGIN);
  const dots = rates.flatMap((rate, i) => (rate.runs ? [{ x: (i + 0.5) * COLUMN, y: y(points(rate)), i }] : []));
  const top = baseline && y(Math.min(100, points(baseline) + LEAST_POINTS));
  const bottom = baseline && y(Math.max(0, points(baseline) - LEAST_POINTS));
  return html`<svg viewBox="0 0 ${width} ${HEIGHT}" aria-hidden="true">
<path class="rule" d="M0 ${y(100)}H${width}M0 ${y(0)}H${width}"/>
${baseline && html`<rect class="band" x="0" y="${top!}" width="${width}" height="${bottom! - top!}"/><path class="level" d="M0 ${y(points(baseline))}H${width}"/>`}
<polyline class="line" points="${dots.map((dot) => `${dot.x},${dot.y}`).join(" ")}"/>
${dots.map((dot) => html`<g><title>${day(nights[dot.i]!)}: ${percent(rates[dot.i]!)}, ${ofRuns(rates[dot.i]!)}</title><rect class="reach" x="${dot.x - COLUMN / 2}" y="0" width="${COLUMN}" height="${HEIGHT}"/><circle class="dot" cx="${dot.x}" cy="${dot.y}" r="4.5"/></g>`)}
</svg>`;
}

/** The Arms side by side, over every Run that counts. */
export function compared({ arms, runs }: Findings) {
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
const ofRuns = ({ passed, runs }: Tally) => `${passed} of ${runs} ${runs === 1 ? "run" : "runs"} passed`;

function median(figures: (number | null)[]) {
  const sorted = figures.filter((figure) => figure !== null).sort((a, b) => a - b);
  const half = sorted.length / 2;
  if (half === 0) return null;
  return Number.isInteger(half) ? (sorted[half - 1]! + sorted[half]!) / 2 : sorted[Math.floor(half)]!;
}

function oursItem(run: Run, tasks: Task[], arms: Arm[]) {
  const task = tasks.find(({ id }) => id === run.task)!;
  const arm = arms.find(({ id }) => id === run.arm)!;
  return html`<li>${square(run)}<div>${task.title}: ${run.note}<p>${describe(arm)} · ${when(run)}</p></div></li>`;
}

function square(run: Run) {
  return html`<a class="run ${look(run)}" href="/runs/${run.id}" aria-label="Run ${run.id}: ${ending(run)}" title="${ending(run)}, ${when(run)}"></a> `;
}
