import { parseLines } from "../perch/agent-stream.ts";
import { describe, type Arm } from "../perch/arms.ts";
import type { Candidate, LeftOut, Search } from "../perch/candidates.ts";
import type { Cause } from "../perch/cause.ts";
import type { Artifacts, Proof, Repository, Run } from "../perch/records.ts";
import type { Task } from "../perch/tasks.ts";

/** Text that is safe to put into a page as it is. */
class Html {
  constructor(readonly text: string) {}
}

type Piece = string | number | Html | Piece[] | null | false;

/** Everything put into a template is escaped, unless it came from this function itself. */
function html(strings: TemplateStringsArray, ...pieces: Piece[]): Html {
  return new Html(strings.reduce((page, text, i) => page + render(pieces[i - 1] ?? null) + text));
}

function render(piece: Piece): string {
  if (piece === null || piece === false) return "";
  if (piece instanceof Html) return piece.text;
  if (Array.isArray(piece)) return piece.map(render).join("");
  return Bun.escapeHTML(String(piece));
}

function shell(title: string, body: Html) {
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

type Evidence = { tasks: Task[]; arms: Arm[]; runs: Run[]; owner: { repositories: Repository[]; proofs: Proof[] } | false };

/** The page. The Owner's copy also has the repositories, the Tasks that weren't fair, and the controls. */
export function page({ tasks, arms, runs, owner }: Evidence) {
  const ours = runs.filter(isOurs);
  const row = (task: Task, arm: Arm) => html`
<tr>
<th scope="row">${task.title}</th>
<td><div class="squares">${runs.filter((run) => run.task === task.id && run.arm === arm.id && !isOurs(run)).map(square)}</div></td>
${owner && html`<td><form method="post" action="/runs"><input type="hidden" name="task" value="${task.id}"><input type="hidden" name="arm" value="${arm.id}"><button>Run now</button></form></td>`}
</tr>`;
  return shell(
    "Canary",
    html`<main>
<h1>Canary</h1>
<p class="lead">Watches the coding agent you pay for, on tasks from your own code.</p>
<section id="evidence">
<h2>The evidence</h2>
${runs.length === 0 && html`<p>No runs yet.</p>`}
${arms.map((arm) => html`
<table>
<caption>${describe(arm)}${passRate(runs.filter((run) => run.arm === arm.id))}</caption>
<tbody>${tasks.map((task) => row(task, arm))}</tbody>
</table>`)}
${ours.length > 0 && html`<h3>Canary's own trouble</h3>
<p>These runs failed because of the computer, the network or the connection to the model, not the agent. They aren't counted.</p>
<ol class="troubles">${ours.map((run) => oursItem(run, tasks, arms))}</ol>`}
</section>
${owner && html`<section id="tasks">
${owner.proofs.length > 0 && html`<h2>Tasks from your commits</h2>
${owner.proofs.map(proofItem)}`}
</section>
<section>
<h2>Find tasks in a repository</h2>
<form action="/candidates" class="ask"><label>Repository on GitHub <input name="repository" placeholder="owner/name" required></label> <button>Find tasks</button></form>
</section>
<section>
<h2>Build the Cage for a repository</h2>
<p>Canary works out how to install it and run its tests, and keeps the computer that worked. Every run of its tasks starts from that.</p>
<form method="post" action="/repositories" class="ask"><label>Repository on GitHub <input name="repository" placeholder="owner/name" required></label> <button>Build the Cage</button></form>
</section>
<section id="repositories">${owner.repositories.map(repositoryItem)}</section>`}
</main>
<dialog id="drawer" aria-label="Run"><form method="dialog"><button>Close</button></form><div id="opened"></div></dialog>`,
  );
}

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

function noCandidates(repository: string, { read, leftOut }: Search) {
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

function candidateItem(repository: string, { sha, title, date, reason }: Candidate) {
  return html`<li><a href="https://github.com/${repository}/commit/${sha}">${title}</a>
<p>${date.slice(0, 10)} · ${reason}</p>
${makeTask(repository, sha, "Make it a task")}</li>`;
}

function makeTask(repository: string, commit: string, text: string) {
  return html`<form method="post" action="/tasks"><input type="hidden" name="repository" value="${repository}"><input type="hidden" name="commit" value="${commit}"><button>${text}</button></form>`;
}

const PROOF_STATE = { proving: "being proven", proven: "proven", rejected: "rejected", failed: "couldn't be proven" };

function proofItem({ task, state, note, output }: Proof) {
  return html`<article class="${state}">
<h3>${task.title}: ${PROOF_STATE[state]}</h3>
<p>${state === "proving" ? "Running its tests three times without the fix and three times with it. No model is involved." : note}</p>
${output && html`<details><summary>What the tests printed</summary><pre>${output}</pre></details>`}
<details><summary>Request</summary><p class="request">${task.request}</p>${original(task)}</details>
<p><a href="https://github.com/${task.repository}/commit/${task.commit}">The commit</a> in ${task.repository}</p>
${state === "failed" && makeTask(task.repository, task.commit, "Try again")}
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

function passRate(runs: Run[]) {
  const scored = runs.filter((run) => run.outcome && !isOurs(run));
  const passed = scored.filter((run) => run.outcome === "passed").length;
  return scored.length > 0 && html`<br>${passed} of ${scored.length} ${scored.length === 1 ? "run" : "runs"} passed`;
}

function oursItem(run: Run, tasks: Task[], arms: Arm[]) {
  const task = tasks.find(({ id }) => id === run.task)!;
  const arm = arms.find(({ id }) => id === run.arm)!;
  return html`<li>${square(run)}<div>${task.title}: ${run.note}<p>${describe(arm)} · ${when(run)}</p></div></li>`;
}

function square(run: Run) {
  return html`<a class="run ${look(run)}" href="/runs/${run.id}" aria-label="Run ${run.id}: ${ending(run)}" title="${ending(run)}, ${when(run)}"></a>`;
}

const isOurs = (run: Run) => run.cause === "ours";
const look = (run: Run) => (isOurs(run) ? "ours" : run.outcome ?? "running");
const ending = (run: Run) => (run.cause && !isOurs(run) ? `${run.outcome}, ${run.cause}` : look(run));
const when = (run: Run) => run.startedAt.slice(0, 16).replace("T", " ") + " UTC";

const WHY: Record<Cause, string> = {
  refused: "The agent declined the task.",
  "gave up": "The agent stopped without changing anything.",
  "wrong fix": "The agent changed code, and the task's own tests still fail.",
  "broke something": "The task's own tests pass, and tests that passed before now fail.",
  "ran out": "The agent didn't finish.",
  ours: "This run is Canary's own trouble, not the agent's, so it isn't counted.",
};

type Opened = { run: Run; task: Task; arm: Arm; artifacts: Artifacts | null };

export function runPage({ run, task, arm, artifacts }: Opened) {
  return shell(
    `${task.title}: ${ending(run)}`,
    html`<main><p class="back"><a href="/">Back to the page</a></p>
<article>
<h2><span class="run ${look(run)}"></span> ${task.title}: ${ending(run)}</h2>
<p>${describe(arm)}<br>${when(run)}</p>
${run.cause && html`<p>${WHY[run.cause]} ${run.note}</p>`}
${artifacts && numbers(run)}
<h3>Request</h3>
<p class="request">${task.request}</p>
${original(task)}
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

function numbers(run: Run) {
  const count = (n: number | null) => (n === null ? "not reported" : n.toLocaleString("en-US"));
  return html`<dl>
<div><dt>Turns</dt> <dd>${count(run.turns)}</dd></div>
<div><dt>Tokens</dt> <dd>${count(run.tokensIn)} in, ${count(run.tokensCached)} from cache, ${count(run.tokensOut)} out</dd></div>
<div><dt>Time</dt> <dd>${run.seconds === null ? "not reported" : `${run.seconds} s`}</dd></div>
<div><dt>Cost</dt> <dd>$${(run.cost ?? 0).toFixed(5)}</dd></div>
<div><dt>Answered by</dt> <dd>${run.model ? html`${run.model} from ${run.upstream}` : "nothing"}</dd></div>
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
