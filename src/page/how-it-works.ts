import type { Arm } from "../perch/arms.ts";
import type { ShownTask } from "../perch/tasks.ts";
import { LEAST_POINTS, RECENT_NIGHTS, type Verdict } from "../perch/verdict.ts";
import { html } from "./html.ts";

const SPRITES = [
  ["The same computer for every run and every agent", "Checkpoint once, restore in under 4 seconds"],
  ["A sign-in for the Owner without writing one", "A private service behind Fly's own login, beside a public one"],
  ["A Canary of your own, not a seat on ours", "Two Sprites in your organisation, made by one script"],
  ["Ten coding agents ready to compare", "Preinstalled on every Sprite, pinned by the checkpoint"],
  [
    "An unattended agent with all permissions off, kept away from your code and keys",
    "Its own Sprite, no GitHub connector, network limited to package registries",
  ],
  ["Model keys that the measured agent can't read", "Connectors: the key never enters the Sprite"],
  ["To cost nothing between nights", "Sleeps when idle, woken by its own schedule"],
  ["A real project's database and services", "Docker inside the Sprite, kept in the checkpoint"],
];

type Plan = { tasks: ShownTask[]; arms: Arm[]; verdict: Verdict; nightlyBudget: number; tasksTonight: number };

const DAYS_A_WEEK = 7;

/** How the Tasks share the budget, when not all of them fit. */
function turns(all: number, tonight: number) {
  if (tonight === all) return "";
  if (tonight === 0) return " No task fits this budget, so nothing will run.";
  const nights = Math.ceil(all / tonight);
  const long = nights > DAYS_A_WEEK ? " That is more than a week: a larger budget would run them all weekly." : "";
  return ` ${tonight} of the ${all} tasks ${tonight === 1 ? "fits" : "fit"} tonight, and they take turns: each has its turn about every ${nights} nights.${long}`;
}

export function howItWorks({ tasks, arms, verdict: { nightsToConfirm }, nightlyBudget, tasksTonight }: Plan) {
  const doors = [...new Set(arms.map((arm) => (arm.upstream ? `${arm.door}, pinned to ${arm.upstream.name}` : `${arm.door}'s own API`)))];
  const byHand = tasks.filter((task) => !("repository" in task || "withheld" in task)).length;
  const fromWhere =
    byHand === 0 ? "" : byHand === tasks.length ? " The tasks here were written by hand." : ` ${byHand} of the ${tasks.length} tasks here were written by hand; the rest come from a repository's history.`;
  return html`<section id="how">
<h2>How it works, and how it's kept honest</h2>
<dl class="honest">
<div><dt>What is measured</dt> <dd>Whether a coding agent can make a change whose result is already known. It starts from the code just before the change, is given the request, and passes only if the change's own tests pass afterwards and no test that passed before now fails. No model's opinion decides it.${fromWhere}</dd></div>
<div><dt>Which door</dt> <dd>${new Intl.ListFormat("en-GB").format(doors)}. A door is the way a model is reached. No other host may answer; if one does, the run isn't counted. This is API billing, not a subscription, which may behave differently.</dd></div>
<div><dt>Tonight's budget</dt> <dd>$${nightlyBudget.toFixed(2)}, the most a night is meant to spend on all its runs together.${turns(tasks.length, tasksTonight)}</dd></div>
<div><dt>Nights to confirm a change</dt> <dd>${
    nightsToConfirm === null
      ? tasks.length ? "None can be, on this budget." : "There are no tasks to run yet."
      : `About ${nightsToConfirm} ${nightsToConfirm === 1 ? "night" : "nights"}, with ${tasksTonight === tasks.length ? "each task" : `${tasksTonight} of the tasks`} run once a night, to tell a pass rate of 80% from one of 60%.${
          nightsToConfirm > RECENT_NIGHTS ? ` That is more than the ${RECENT_NIGHTS} nights being compared, so on this plan only a larger drop is likely to be noticed.` : ""
        }`
  } The canary goes quiet only when the last ${RECENT_NIGHTS} nights are at least ${LEAST_POINTS} points under the baseline and that is unlikely to be chance.</dd></div>
</dl>
<h3>Why it runs on Sprites</h3>
<table class="sprites">
<thead><tr><th scope="col">Canary needs</th><th scope="col">Sprites give</th></tr></thead>
<tbody>${SPRITES.map(([need, give]) => html`<tr><td>${need!}</td><td>${give!}</td></tr>`)}</tbody>
</table>
</section>`;
}
