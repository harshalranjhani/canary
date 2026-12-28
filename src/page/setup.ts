import { describe, type Arm } from "../perch/arms.ts";
import type { Candidate, Search } from "../perch/candidates.ts";
import type { ConnectorState } from "../perch/connectors.ts";
import type { ListedRepository } from "../perch/github.ts";
import type { Night, Proof, Repository, Run, Setup } from "../perch/records.ts";
import { compared } from "./evidence.ts";
import { html, type Html } from "./html.ts";
import { candidateLines, noCandidates, shell } from "./page.ts";
import { isOurs } from "./wording.ts";

/** A connector as the first step shows it. */
export type SeenConnector = { name: string; use: string; optional: boolean; state: ConnectorState };

/** The steps that are open so far. Each needs the one before it. */
export type SetupSteps = {
  connectors: SeenConnector[];
  repositories?: ListedRepository[];
  chosen?: {
    repository: string;
    search: Search;
    /** The commits ticked, or null while the choice is still Canary's. */
    ticked: string[] | null;
  };
  /** What the last step says it may cost and proposes as limits, in dollars. */
  start?: { cost: number; limit: number; nightlyBudget: number; arms: Arm[] };
};

function screen(steps: (Html | null)[]) {
  return shell(
    "Set up your Canary",
    html`<main class="setup"><p class="back"><a href="/">Go to the page</a></p>
<h1>Set up your Canary</h1>
${steps}
</main>`,
  );
}

/** Setup as the Owner goes through it. Nothing is kept or spent until they press Start. */
export function setupPage({ connectors, repositories, chosen, start }: SetupSteps) {
  return screen([
    connect(connectors, { isLastOpen: !repositories && !chosen }),
    repositories ? pickRepository(repositories) : null,
    chosen ? chosenRepository(chosen.repository, html` · <a href="/setup?step=repository">Choose another</a>`) : null,
    chosen ? pickTasks(chosen, start) : null,
  ]);
}

const isMissing = ({ state }: SeenConnector) => "missing" in state;

function connect(connectors: SeenConnector[], { isLastOpen }: { isLastOpen: boolean }) {
  const needed = connectors.filter((connector) => isMissing(connector) && !connector.optional).map(({ name }) => name);
  const next = needed.length
    ? html`<p>Connect ${new Intl.ListFormat("en-GB").format(needed)} to go on. This screen notices by itself.</p>`
    : html`<form action="/setup"><button class="primary" name="step" value="repository">Continue</button></form>`;
  return html`<section id="connect"${isLastOpen && connectors.some(isMissing) && html` class="live"`}>
<h2>1. Connect</h2>
<ul class="connectors">${connectors.map(connectorItem)}</ul>
${isLastOpen && next}
</section>`;
}

function connectorItem({ name, use, optional, state }: SeenConnector) {
  const [says, link] = "missing" in state ? [state.missing, `Connect ${name}`] : [`${name} is connected.`, `Manage ${name}`];
  return html`<li>${says} <a href="${state.link}" target="_blank" rel="noopener">${link}</a><p>${use}${optional && " Optional."}</p></li>`;
}

function pickRepository(repositories: ListedRepository[]) {
  return html`<section id="repository">
<h2>2. Repository</h2>
${
    repositories.length === 0
      ? html`<p>GitHub lists no repositories of yours.</p>`
      : html`<p>Canary only ever reads it. The one you pushed to last comes first.</p>
<form action="/setup" class="ask"><label>Your repositories <select name="repository">${repositories.map(
          ({ full_name, private: isPrivate }) => html`<option value="${full_name}">${full_name}${isPrivate && " (private)"}</option>`,
        )}</select></label> <button class="primary">Find tasks</button></form>`
  }
</section>`;
}

function chosenRepository(repository: string, another: Html | null = null) {
  return html`<section id="repository">
<h2>2. Repository</h2>
<p>${repository}${another}</p>
</section>`;
}

/** The last two steps are one form, so that what is ticked is always what is started. */
function pickTasks({ repository, search, ticked }: NonNullable<SetupSteps["chosen"]>, start: SetupSteps["start"]) {
  const { best, others } = search;
  if (best.length === 0) return html`<section id="candidates"><h2>3. Tasks</h2>${noCandidates(repository, search)}</section>`;
  const items = (candidates: Candidate[], byDefault: boolean) =>
    html`<ul class="checks">${candidates.map((one) => candidateItem(repository, one, tick(one, ticked?.includes(one.sha) ?? byDefault)))}</ul>`;
  return html`<form ${start ? html`method="post" ` : null}action="/setup"><input type="hidden" name="repository" value="${repository}">
<section id="candidates">
<h2>3. Tasks</h2>
<p>These commits changed code and tests together, so each can be asked of an agent again. After you press Start, each is proven first: its tests must fail three times without the change and pass three times with it.</p>
${ticked?.length === 0 && html`<p><strong>Tick at least one.</strong></p>`}
${items(best, true)}
${others.length > 0 && html`<h3>The others</h3>${items(others, false)}`}
${!start && html`<p class="go"><button class="primary" name="step" value="start">Use these tasks</button></p>`}
</section>
${start ? startNow(start, ticked!.length) : null}
</form>`;
}

const tick = ({ sha, title }: Candidate, on: boolean) =>
  html`<input type="checkbox" name="commit" value="${sha}" aria-label="${title}"${on && html` checked`}>`;

function candidateItem(repository: string, candidate: Candidate, box: Html | null, proof: Html | null = null) {
  return html`<li class="candidate">${box}<div>${candidateLines(repository, candidate)}${proof}</div></li>`;
}

function startNow({ cost, limit, nightlyBudget, arms }: NonNullable<SetupSteps["start"]>, tasks: number) {
  return html`<section id="start">
<h2>4. Start</h2>
<p>First comparison: about $${cost.toFixed(2)}. Then up to $${nightlyBudget.toFixed(2)} a night. Nothing is spent until you press Start.</p>
<p>Canary builds the Cage, the computer every run starts from, and proves the tasks. Then ${tasks === 1 ? "the task is" : `each of the ${tasks} tasks is`} attempted once by each of these:</p>
<ul>${arms.map((arm) => html`<li>${describe(arm)}</li>`)}</ul>
<p class="faint">Proving asks no model. Working out how to install the repository asks one up to three times, which should come to less than a cent and isn't counted here.</p>
<div class="ask"><label>First comparison, at most, in dollars <input type="number" name="first" min="0.01" step="0.01" value="${limit.toFixed(2)}" required></label>
<label>Nightly budget in dollars <input type="number" name="budget" min="0.01" step="0.01" value="${nightlyBudget.toFixed(2)}" required></label></div>
<p class="go"><button class="primary">Start</button> <button formmethod="get" name="step" value="start">Work out the cost again</button> <span class="faint">if you changed what is ticked</span></p>
</section>`;
}

export type SetupUnderWay = {
  connectors: SeenConnector[];
  setup: Setup;
  /** The proof of each commit, where there is one. */
  proofs: (Proof | null)[];
  repository: Repository | null;
  /** The first comparison, once it has begun, with its own Runs and who made them. */
  comparison: { night: Night; runs: Run[]; arms: Arm[] } | null;
};

/** Setup once Start has been pressed: the proof beside each commit, and how far it all is. */
export function setupProgressPage({ connectors, setup, proofs, repository, comparison }: SetupUnderWay) {
  return screen([
    connect(connectors, { isLastOpen: false }),
    chosenRepository(setup.repository),
    html`<section id="candidates">
<h2>3. Tasks</h2>
<ul class="checks">${setup.candidates.map((one, i) => candidateItem(setup.repository, one, null, proofLine(proofs[i]!, setup)))}</ul>
</section>`,
    html`<section id="start"${(setup.state === "preparing" || comparison?.night.state === "running") && html` class="live"`}>
<h2>4. Start</h2>
${comparison ? comparing(comparison, setup.state === "stopped") : setup.state === "stopped" ? stopped(setup, repository) : preparing(setup, proofs, repository)}
${setup.state === "stopped" && waysOn(setup)}
</section>`,
  ]);
}

const PROOF = { proving: "Being proven.", proven: "Proven.", rejected: "Rejected.", failed: "Couldn't be proven." };

function proofLine(proof: Proof | null, { state }: Setup) {
  if (!proof) return html`<p class="now">${state === "preparing" ? "Waiting to be proven." : "Not proven."}</p>`;
  return html`<p class="now">${PROOF[proof.state]} ${proof.note}</p>`;
}

const GOES_ON = "You can close this screen: it goes on by itself.";

function preparing({ repository: name }: Setup, proofs: (Proof | null)[], repository: Repository | null) {
  if (repository?.state !== "built")
    return html`<p>Building the Cage for ${name}: installing it and running its tests. This can take several minutes. ${GOES_ON}</p>`;
  const done = proofs.filter((proof) => proof && proof.state !== "proving").length;
  return html`<p>The Cage is ready. Proving the tasks: ${done} of ${proofs.length} done. ${GOES_ON}</p>`;
}

function stopped({ repository: name, note }: Setup, repository: Repository | null) {
  const unbuilt = repository?.state === "failed";
  return html`<p><strong>Setup stopped.</strong> ${unbuilt && `Canary couldn't get ${name} ready to run tasks in.`} ${note}</p>
${unbuilt && repository.output && html`<details><summary>What the Cage printed</summary><pre>${repository.output}</pre></details>`}`;
}

function waysOn({ repository: name, candidates }: Setup) {
  return html`<div class="go"><form action="/setup"><button class="primary" name="step" value="repository">Choose another repository</button></form>
<form action="/setup"><input type="hidden" name="repository" value="${name}">${candidates.map(({ sha }) => html`<input type="hidden" name="commit" value="${sha}">`)}<button name="step" value="start">Go back and try again</button></form></div>`;
}

function comparing({ night, runs, arms }: NonNullable<SetupUnderWay["comparison"]>, isShort: boolean) {
  const made = `${runs.filter(({ outcome }) => outcome).length} of ${night.plan.length} runs made.`;
  const ours = runs.filter(isOurs).length;
  const became = night.state === "running" ? "is under way" : isShort ? "was cut short" : "is done";
  return html`<p>The first comparison ${became}: ${made} ${night.state === "running" ? GOES_ON : night.note}</p>
${ours > 0 && html`<p>${ours} ${ours === 1 ? "isn't" : "aren't"} counted, because of trouble on Canary's own side. The page says what it was.</p>`}
${compared({ arms, runs })}
${!isShort && html`<p class="go"><a class="button primary" href="/">Open your page</a></p>`}`;
}
