import { describeModel } from "../perch/arms.ts";
import { ROUTER, type Offer, type Offers } from "../perch/offers.ts";
import type { Try } from "../perch/tries.ts";
import { html } from "./html.ts";
import { shell } from "./page.ts";
import { dollars } from "./wording.ts";

type Trying = Offers & {
  /** The model the Owner picked, and the ways to try it, the proposed one first. */
  chosen: { offer: Offer; tries: Try[] } | null;
  tasks: number;
  nightlyBudget: number;
  /** What is left of it today. */
  left: number;
};

export const NOT_ENOUGH = "What is left of today's budget isn't enough to try this model. Raise the nightly budget on your page, or come back tomorrow.";

/** How a model is named in the address and in the forms. */
export const nameOffer = ({ door, model }: Offer) => `${door}:${model}`;

/** Where the Owner picks a model to try. Nothing is spent until they press the last button. */
export function tryPage({ offers, trouble, chosen, ...budget }: Trying) {
  return shell(
    "Try a model",
    html`<main class="setup"><p class="back"><a href="/">Back to the page</a></p>
<h1>Try a model</h1>
<p class="lead">It attempts your tasks straight away, on the same restored computer as every other run, and joins the comparison on your page. It runs this once: your nights stay as they are.</p>
<section>
<h2>1. Model</h2>
<form action="/models" class="ask"><label>Models your connectors offer <select name="model">${groups(offers).map(
      ([label, its]) => html`<optgroup label="${label}">${its.map((offer) => option(offer, chosen?.offer))}</optgroup>`,
    )}</select></label> <button${!chosen && html` class="primary"`}>See what it costs</button></form>
<p class="faint">Models that can't use tools are left out, since a coding agent can't work with them, and so are names that move from one model to another.</p>
${trouble && html`<p>${trouble} Its own models can't be tried just now.</p>`}
</section>
${chosen && cost(chosen, budget)}
</main>`,
  );
}

/** By Door, and within a router by who made the model, so that a long list can be found one's way in. */
function groups(offers: Offer[]) {
  const label = ({ door, model }: Offer) => (door === ROUTER ? `Via ${door}: ${model.split("/")[0]}` : `Direct from ${door}`);
  return [...Map.groupBy(offers, label)];
}

function option(offer: Offer, chosen: Offer | undefined) {
  const name = offer.door === ROUTER ? offer.model.split("/").slice(1).join("/") : offer.model;
  const value = nameOffer(offer);
  return chosen === offer ? html`<option value="${value}" selected>${name}</option>` : html`<option value="${value}">${name}</option>`;
}

function cost({ offer, tries }: NonNullable<Trying["chosen"]>, { tasks, nightlyBudget, left }: Omit<Trying, keyof Offers | "chosen">) {
  const [first] = tries;
  const fits = tries.some(({ plan }) => plan.length > 0);
  const byRouter = offer.door === ROUTER;
  return html`<section id="cost">
<h2>2. Cost</h2>
${
    !first
      ? html`<p>No upstream provider can serve ${offer.model} to a coding agent at the moment. Pick another model.</p>`
      : tasks === 0
        ? html`<p>There are no tasks to try it on yet.</p>`
        : html`<form method="post" action="/tries"><input type="hidden" name="model" value="${nameOffer(offer)}">
${
  byRouter
    ? html`<h3>Upstream provider</h3>
<ul class="checks">${upstreamItem(first, tasks, true)}</ul>
${tries.length > 1 && html`<details><summary>Other upstream providers</summary><ul class="checks">${tries.slice(1).map((one) => upstreamItem(one, tasks, false))}</ul></details>`}
<p>Every request goes to the one you pick, and no other may answer. Canary proposes the cheapest that says it serves the model at 8 bits or more, where there is one.</p>`
    : html`<p>${describeModel(first.arm)}: ${price(first, tasks)}.</p>`
}
<p>$${Math.max(0, left).toFixed(2)} is left of today's budget of $${nightlyBudget.toFixed(2)}. ${fits ? "What this costs counts against it, and it stops before a run that would go over." : NOT_ENOUGH}</p>
<p class="faint">The cost is a guess, from what your own agent's runs have taken. A model that needs more turns costs more.</p>
${fits && html`<p class="go"><button class="primary">Try it</button></p>`}</form>`
  }
</section>`;
}

function upstreamItem(one: Try, tasks: number, proposed: boolean) {
  return html`<li><label><input type="radio" name="upstream" value="${one.arm.upstream!.pin}"${proposed && html` checked`}> ${upstreamOf(one)}: ${price(one, tasks)}</label></li>`;
}

function upstreamOf({ arm, way }: Try) {
  return `${arm.upstream!.name} (${arm.upstream!.pin})${way.bits ? `, ${way.bits}-bit` : ""}`;
}

function price({ plan, cost }: Try, tasks: number) {
  if (plan.length === 0) return `about ${dollars(cost)} for one task, more than is left today`;
  return `about ${dollars(cost)} for ${plan.length === tasks ? "" : `${plan.length} of `}${tasks} ${tasks === 1 ? "task" : "tasks"}`;
}
