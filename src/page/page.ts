import { parseLines } from "../perch/agent-stream.ts";
import { describe, describeModel, WEAKER_MODELS, type Arm } from "../perch/arms.ts";
import type { Candidate, LeftOut, Search } from "../perch/candidates.ts";
import type { Cause } from "../perch/cause.ts";
import { VISITORS_DRILLS_A_DAY } from "../perch/drill.ts";
import type { AnyRun, Artifacts, Night, Proof, Repository, Setup } from "../perch/records.ts";
import type { ScheduleSeen } from "../perch/schedule.ts";
import type { Sharing } from "../perch/sharing.ts";
import type { ShownTask, Task } from "../perch/tasks.ts";
import { canary } from "./canary.ts";
import { compared, evidence, type Findings } from "./evidence.ts";
import { howItWorks } from "./how-it-works.ts";
import { html, type Html } from "./html.ts";
import { dollars, duration, ending, look, when, whoAnswered } from "./wording.ts";

export function shell(title: string, body: Html) {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="/style.css">
<script type="module" src="/page.js"></script>
</head>
<body>
${body}
</body>
</html>
`.text;
}

export function notice(message: string, link?: { text: string; href: string }) {
  return shell(
    "Canary",
    html`<main><p>${message}</p><p>${link ? html`<a href="${link.href}">${link.text}</a> · ` : null}<a href="/">Back to the page</a></p></main>`,
  );
}

type Shown = Findings & {
  /** The most a Night may spend, in dollars. */
  nightlyBudget: number;
  /** How many of the Tasks fit in it. */
  tasksTonight: number;
  /** The Night whose Song a press on the canary plays, if there is one. */
  song: Night["id"] | null;
  /** Whether whoever is looking may make the model worse, and there are Runs to hold that against. */
  mayDrill: boolean;
  /** The Arms the Owner tried, which are shown beside the watched ones. */
  tried: Arm[];
  repositories: Repository[];
  proofs: Proof[];
  /** Null on the page a Visitor sees. */
  owner: OwnersOwn | null;
};

/** The model the drill swaps in, and whether Visitors may press the button. */
export type DrillSettings = { model: string; visitors: boolean };

/** What the Owner's controls show that the platform keeps. */
export type PlatformSeen = { schedule: ScheduleSeen; sharing: Sharing | "unreadable" };

type OwnersOwn = PlatformSeen & { setup: Setup | null; drill: DrillSettings };

/** The page. The Owner's copy also has the controls. */
export function page({ owner, song, mayDrill, tried, ...watched }: Shown) {
  const { verdict } = watched;
  const shown = { ...watched, arms: [...watched.arms, ...tried] };
  return shell(
    "Canary",
    html`<header id="first">
${song === null ? canary(verdict.state) : html`<a class="singer" href="/songs/${song}" aria-label="The canary is ${verdict.state}: hear the Song" title="Hear the Song">${canary(verdict.state)}</a>`}
<h1>${verdict.sentence}</h1>
<div class="action">${mayDrill && html`<form method="post" action="/drill"><button class="primary">Make the model worse</button></form>`}${owner && !mayDrill && watched.runs.length > 0 && html`<a class="button primary" href="/demo">Replay an example drill</a>`}${owner ? wayToSetup(owner.setup, shown.proofs, !mayDrill) : html`<button${!mayDrill && html` class="primary"`} popovertarget="get-your-own">Get your own Canary</button>`}</div>
</header>
<main>
${owner && yourControls(owner, shown)}
${evidence(shown)}
${compared(shown)}
${repositoriesAndTasks(shown, owner !== null)}
${howItWorks(shown)}
</main>
${owner === null && getYourOwn}
${drawer}`,
  );
}

/** Where a Run opens, beside the page it was opened from. */
export const drawer = html`<dialog id="drawer" aria-label="Run"><form method="dialog"><button>Close</button></form><div id="opened"></div></dialog>`;

const INSTALL = "curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh";

/** What a Visitor's button opens. */
const getYourOwn = html`<div id="get-your-own" popover role="dialog" aria-labelledby="own-title">
<h2 id="own-title">Get your own Canary</h2>
<p>It runs on two Sprites in your own Fly.io organisation, and watches the coding agent you pay for on your own code. With the Fly CLI installed and signed in, run this on your computer:</p>
<pre><code>${INSTALL}</code></pre>
<button data-copy hidden>Copy</button>
<p>It ends with the address of your setup screen.</p>
</div>`;

/** Shown until setup has led to a comparison, or the Owner has proven a Task without it. */
function wayToSetup(setup: Setup | null, proofs: Proof[], primary: boolean) {
  const words: Record<Setup["state"], string | null> = { preparing: "See how setup is going", stopped: "Setup stopped: see why", started: null };
  const text = setup ? words[setup.state] : proofs.some(({ state }) => state === "proven") ? null : "Set up your Canary";
  return text && html`<a class="button${primary && " primary"}" href="/setup">${text}</a>`;
}

function yourControls({ schedule, sharing, drill }: OwnersOwn, { nightlyBudget, repositories }: Pick<Shown, "nightlyBudget" | "repositories">) {
  return html`<section id="controls">
<h2>Your controls</h2>
<form method="post" action="/runs"><p>Make a night's worth of runs straight away, within the nightly budget.${schedule !== null && " The scheduled night still comes, unless these runs last more than two hours past its time."}</p>
<button>Run now</button></form>
<form action="/models"><p>See how another model does on your tasks, straight away. You see the cost first.</p>
<button>Choose a model</button></form>
<form method="post" action="/budget"><p>The most a night may spend. A change counts from the next night.</p>
<div class="ask"><label>Nightly budget in dollars <input type="number" name="budget" min="0.01" step="0.01" value="${nightlyBudget.toFixed(2)}" required></label> <button>Save</button></div></form>
${runTime(schedule)}
${drillSettings(drill)}
${whoSees(sharing, repositories)}
</section>`;
}

/** Whether the page is public, and the one command that changes it: the Perch holds no right to do that. */
function whoSees(sharing: PlatformSeen["sharing"], repositories: Repository[]) {
  if (sharing === "unreadable") return html`<div id="sharing"><p>Canary couldn't see whether your page is public just now. Reload to ask again.</p></div>`;
  const { isPublic, address, perch, organisation } = sharing;
  const command = `fly sprites config update -o ${organisation} ${perch} --url-auth ${isPublic ? "sprite" : "public"}`;
  const now = isPublic
    ? html`Your page is public: anyone can open <a href="${address}">${address}</a>. To make it private again, run this on your own computer, then reload.`
    : "Your page is private: opening it takes a Fly login. To make it public, run this on your own computer, then reload. Your controls stay private.";
  const privateOnes = repositories.filter((repository) => repository.isPrivate).map(({ name }) => name);
  const outcomesOnly = `Of ${new Intl.ListFormat("en-GB").format(privateOnes)}, which ${privateOnes.length === 1 ? "is" : "are"} private, Visitors see outcomes only: no request, transcript, diff or test output.`;
  return html`<div id="sharing"><p>${now}${privateOnes.length > 0 && ` ${outcomesOnly}`}</p>
${copied(command)}
</div>`;
}

/** A command to run elsewhere. The script shows the button, which does nothing without it. */
function copied(command: string) {
  return html`<div class="copy"><code>${command}</code> <button type="button" data-copy hidden>Copy</button></div>`;
}

function drillSettings({ model, visitors }: DrillSettings) {
  const option = (value: string, text: string, chosen: boolean) =>
    chosen ? html`<option value="${value}" selected>${text}</option>` : html`<option value="${value}">${text}</option>`;
  return html`<form method="post" action="/drill-settings"><p>What “Make the model worse” swaps in, for three quick runs that count towards nothing. Visitors get a recording once their live ones for the day, or the day's budget, are used up.</p>
<div class="ask"><label>Weaker model <select name="model">${WEAKER_MODELS.map((one) => option(one.model, describeModel(one), one.model === model))}</select></label>
<label>Visitors may press it <select name="visitors">${option("no", "No", !visitors)}${option("yes", `Yes, ${VISITORS_DRILLS_A_DAY} times a day`, visitors)}</select></label> <button>Save</button></div></form>`;
}

function runTime(schedule: ScheduleSeen) {
  if (schedule === "unreadable") return html`<p>Canary couldn't read its schedule just now, so the run time can't be changed here.</p>`;
  if (schedule === null) return html`<p>No night is scheduled, so runs are made only when you ask for them.</p>`;
  const { time, timeZone } = schedule;
  return html`<form method="post" action="/run-time"><p>${time ? "Nights start by themselves at this time" : "The schedule isn't once a day at the moment. Saving a time makes it so"}, in ${timeZone}.</p>
<div class="ask"><label>Run time <input type="time" name="time" value="${time}" required></label> <button>Save</button></div></form>`;
}

function repositoriesAndTasks({ repositories, proofs }: Pick<Shown, "repositories" | "proofs">, forOwner: boolean) {
  return html`<section id="tasks">
${proofs.length > 0 && html`<h2>Tasks from ${forOwner ? "your " : ""}commits</h2>
${proofs.map((proof) => proofItem(proof, forOwner))}`}
</section>
${forOwner && findAndBuild}
<section id="repositories">${!forOwner && repositories.length > 0 && html`<h2>Where the tasks come from</h2>`}${repositories.map(repositoryItem)}</section>`;
}

const findAndBuild = html`<section>
<h2>Find tasks in a repository</h2>
<form action="/candidates" class="ask"><label>Repository on GitHub <input name="repository" placeholder="owner/name" required></label> <button>Find tasks</button></form>
</section>
<section>
<h2>Build the Cage for a repository</h2>
<p>Canary works out how to install it and run its tests, and keeps the computer that worked. Every run of its tasks starts from that.</p>
<form method="post" action="/repositories" class="ask"><label>Repository on GitHub <input name="repository" placeholder="owner/name" required></label> <button>Build the Cage</button></form>
</section>`;

/** The commits of a repository that would make good Tasks, or why there are none. */
export function candidatesPage(repository: string, search: Search) {
  const { best, others } = search;
  const total = best.length + others.length;
  const list = (candidates: Candidate[]) =>
    html`<ol class="candidates">${candidates.map((candidate) => candidateItem(repository, candidate))}</ol>`;
  return shell(
    `Tasks in ${repository}`,
    html`<main><p class="back"><a href="/">Back to the page</a></p>
<h1>Tasks in ${repository}</h1>
${best.length === 0 ? noCandidates(repository, search) : html`<p class="lead">${total} of the last ${search.read} commits would make ${total === 1 ? "a good task" : "good tasks"}.</p>
<h2>The best</h2>
${list(best)}`}
${others.length > 0 && html`<h2>The others</h2>
${list(others)}`}
</main>`,
  );
}

export function noCandidates(repository: string, { read, leftOut }: Search) {
  if (read === 0) return html`<p>${repository} has no commits yet.</p>`;
  const was = (n: number) => (n === 1 ? "was" : "were");
  const words: Record<LeftOut, (n: number) => string> = {
    "not code and tests": () => "didn't change tests and other files together",
    "too big": (n) => `${was(n)} too big`,
    "nothing asked": () => "didn't say what was wanted",
    "nothing before it": () => "had no commit before it",
  };
  const reasons = (Object.keys(words) as LeftOut[]).filter((why) => leftOut[why] > 0);
  return html`<p>Canary read the last ${read === 1 ? "commit" : `${read} commits`}, and none would make a good task. A good task is a small commit that changed code and its tests together and says what was wanted.</p>
<ul>${reasons.map((why) => html`<li>${leftOut[why]} ${words[why](leftOut[why])}</li>`)}</ul>
<p>Try another repository.</p>`;
}

/** A commit by its title, with why it is a candidate. */
export function candidateLines(repository: string, { sha, title, date, reason }: Candidate) {
  return html`<a href="https://github.com/${repository}/commit/${sha}" target="_blank" rel="noopener">${title}</a>
<p>${date.slice(0, 10)} · ${reason}</p>`;
}

function candidateItem(repository: string, candidate: Candidate) {
  return html`<li>${candidateLines(repository, candidate)}
${makeTask(repository, candidate.sha, "Make it a task")}</li>`;
}

function makeTask(repository: string, commit: string, text: string) {
  return html`<form method="post" action="/tasks"><input type="hidden" name="repository" value="${repository}"><input type="hidden" name="commit" value="${commit}"><button>${text}</button></form>`;
}

const PROOF_STATE = { proving: "being proven", proven: "proven", rejected: "rejected", failed: "couldn't be proven" };

function proofItem({ task, state, note, output }: Proof, forOwner: boolean) {
  return html`<article class="${state}">
<h3>${task.title}: ${PROOF_STATE[state]}</h3>
<p>${state === "proving" ? "Running its tests three times without the fix and three times with it. No model is involved." : note}</p>
${output && html`<details><summary>What the tests printed</summary><pre>${output}</pre></details>`}
<details><summary>Request</summary><p class="request">${task.request}</p>${original(task)}</details>
<p><a href="https://github.com/${task.repository}/commit/${task.commit}">The commit</a> in ${task.repository}</p>
${forOwner && state === "failed" && makeTask(task.repository, task.commit, "Try again")}
</article>`;
}

/** The request before Canary tidied it, if that changed anything. */
function original(task: Task) {
  if (!("original" in task) || task.original === task.request) return null;
  return html`<details><summary>As it was written</summary><p class="request">${task.original}</p></details>`;
}

const BUILD_STATE = { building: "building", built: "ready", failed: "couldn't be built" };

function repositoryItem({ name, state, note, output, built }: Repository) {
  return html`<article class="${state}">
<h3>${name}: ${BUILD_STATE[state]}</h3>
${state === "building" && html`<p>Installing it and running its tests. This can take several minutes.</p>`}
${state === "failed" && html`<p>${note}</p>`}
${output && html`<details><summary>What the Cage printed</summary><pre>${output}</pre></details>`}
${built && html`${state !== "built" && html`<p>Its runs still start from the last build that worked:</p>`}
<dl>
<div><dt>Install</dt> <dd><code>${built.install || "nothing to install"}</code></dd></div>
<div><dt>Test</dt> <dd><code>${built.test}</code></dd></div>
<div><dt>Checkpoint</dt> <dd>${built.checkpoint}</dd></div>
</dl>
<p><a href="/repositories/${name}/canary.yml">canary.yml</a></p>`}
</article>`;
}

const WHY: Record<Cause, string> = {
  refused: "The agent declined the task.",
  "gave up": "The agent stopped without changing anything.",
  "wrong fix": "The agent changed code, and the task's own tests still fail.",
  "broke something": "The task's own tests pass, and tests that passed before now fail.",
  "ran out": "The agent didn't finish.",
  ours: "This run is Canary's own trouble, not the agent's, so it isn't counted.",
};

type Opened = { run: AnyRun; task: ShownTask; arm: Arm; artifacts: Artifacts | null; drill: number | null };

/** One Run in full. `drill` is the drill it was part of, if it was. */
export function runPage({ run, task, arm, artifacts, drill }: Opened) {
  return shell(
    `${task.title}: ${ending(run)}`,
    html`<main><p class="back">${drill ? html`<a href="/drills/${drill}">Back to the drill</a>` : html`<a href="/">Back to the page</a>`}</p>
<article>
<h2><span class="run ${look(run)}"></span> ${task.title}: ${ending(run)}</h2>
<p>${describe(arm)}<br>${when(run)}</p>
${drill && html`<p>Part of a drill, so it counts towards nothing.</p>`}
${run.cause && html`<p>${WHY[run.cause]} ${run.note}</p>`}
${artifacts && numbers(run)}
${"withheld" in task ? html`<p>The repository is private, so what was asked, done and printed is for the Owner only.</p>` : asked(task)}
${artifacts && html`
<h3>Transcript</h3>
${transcript(artifacts.transcript)}
<h3>Diff</h3>
${artifacts.diff ? html`<pre>${artifacts.diff}</pre>` : html`<p>The agent changed nothing.</p>`}
<h3>Test output</h3>
<pre>${artifacts.testOutput}</pre>`}
</article></main>`,
  );
}

function asked(task: Task) {
  return html`<h3>Request</h3>
<p class="request">${task.request}</p>
${original(task)}`;
}

function numbers(run: AnyRun) {
  const count = (n: number | null) => (n === null ? "not reported" : n.toLocaleString("en-US"));
  return html`<dl>
<div><dt>Turns</dt> <dd>${count(run.turns)}</dd></div>
<div><dt>Tokens</dt> <dd>${count(run.tokensIn)} in, ${count(run.tokensCached)} from cache, ${count(run.tokensOut)} out</dd></div>
<div><dt>Time</dt> <dd>${run.seconds === null ? "not reported" : duration(run.seconds)}</dd></div>
<div><dt>Cost</dt> <dd>${dollars(run.cost ?? 0)}</dd></div>
<div><dt>Answered by</dt> <dd>${run.model ? whoAnswered(run) : "nothing"}</dd></div>
</dl>`;
}

function transcript(lines: string) {
  const parts = parseLines(lines).flatMap((line): Html[] => {
    if (line.type === "result" && line.subtype === "error_max_turns")
      return [html`<li><p>Stopped at the limit on turns.</p></li>`];
    if (line.type !== "assistant" && line.type !== "user") return [];
    const content = line.message?.content;
    if (!Array.isArray(content)) return [];
    return content.flatMap((part): Html[] => {
      if (part.type === "text") return [html`<li><p>${part.text}</p></li>`];
      if (part.type === "thinking" && part.thinking)
        return [html`<li><details><summary>Thinking</summary><p>${part.thinking}</p></details></li>`];
      if (part.type === "tool_use")
        return [html`<li><details><summary>${part.name}</summary><pre>${JSON.stringify(part.input, null, 2)}</pre></details></li>`];
      if (part.type === "tool_result")
        return [html`<li><details><summary>Result</summary><pre>${plain(part.content)}</pre></details></li>`];
      return [];
    });
  });
  return parts.length ? html`<ol class="transcript">${parts}</ol>` : html`<p>The agent said nothing.</p>`;
}

function plain(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => part.text ?? `[${part.type}]`).join("\n");
  return "";
}
