import { join } from "node:path";
import { candidatesPage, notice, page, runPage } from "../page/page.ts";
import type { Arm } from "./arms.ts";
import type { Cage } from "./cage.ts";
import { BuildError, buildCage } from "./build.ts";
import { findCandidates } from "./candidates.ts";
import { findConnector } from "./connectors.ts";
import { GitHub, GitHubError, isRepositoryName } from "./github.ts";
import { nightOf, Records } from "./records.ts";
import { OWN_AGENT } from "./own-agent.ts";
import { packedKit, writtenKit } from "./kit.ts";
import { prove } from "./prover.ts";
import { attempt, type JobPlan, type RunPlan } from "./runner.ts";
import { packTask, readTask } from "./task-maker.ts";
import type { CommitTask, WrittenTask } from "./tasks.ts";
import { verdict } from "./verdict.ts";

export type PerchOptions = {
  cage: Cage;
  /** The platform's bridge, where the connector gateway is. */
  bridge: string;
  /** Where the SQLite file is. */
  records: string;
  /** The Cage with no repository in it. */
  checkpoint: string;
  /** The hand-written Tasks. */
  tasks: WrittenTask[];
  arms: Arm[];
  /** The most a Night may spend, in dollars. */
  nightlyBudget: number;
  pagePort: number;
  ownerPort: number;
  /** How often to ask the Cage whether a job has ended. */
  pollMs: number;
  /** The longest to wait for a job, if not the job's own limit. */
  waitSeconds?: number;
};

export type Perch = { page: string; owner: string; stop(): Promise<void> };

/** Longer than copying a repository twice can take. */
const COPYING_SECONDS = 15 * 60;

/** Starts the Perch's two services: the page, and the Owner's copy of it with controls. */
export function startPerch(options: PerchOptions): Perch {
  const records = new Records(options.records);
  for (const task of options.tasks) records.saveTask(task);
  for (const arm of options.arms) records.saveArm(arm);
  records.closeInterrupted();
  const stopping = new AbortController();
  const { cage, pollMs, waitSeconds } = options;
  const jobs: JobPlan = { cage, pollMs, waitSeconds, signal: stopping.signal };

  /** Where a connector is, or the answer that tells the Owner how to connect it. */
  async function connect(name: string) {
    const connector = await findConnector(options.bridge, name);
    if ("missing" in connector) return html(notice(connector.missing, { text: `Connect ${name}`, href: connector.link }), 409);
    return connector;
  }

  async function runNow(request: Request) {
    const form = await request.formData();
    const task = records.tasks().find((t) => t.id === form.get("task"));
    const arm = records.arms().find((a) => a.id === form.get("arm"));
    if (!task || !arm) return html(notice("There is no such task or agent."), 404);

    const door = await connect(arm.door);
    if (door instanceof Response) return door;
    const ownDoor = await connect(OWN_AGENT.door);
    if (ownDoor instanceof Response) return ownDoor;

    const busy = whatIsUnderWay();
    if (busy) return html(notice(busy), 409);

    const [checkpoint, kit] =
      "commit" in task ? [task.checkpoint, packedKit(task.testCommand, records.pack(task.id))] : [options.checkpoint, writtenKit(task)];
    const id = records.begin(task.id, arm.id);
    void carryOut(id, { task, kit, arm, baseUrl: door.baseUrl, modelUrl: ownDoor.baseUrl, checkpoint, name: `run-${id}` });
    return Response.redirect("/", 303);
  }

  /** There is one Cage, so Runs, builds and proofs go one at a time. */
  function whatIsUnderWay() {
    const oneAtATime = "There is one computer to run on, so they go one at a time.";
    if (records.runs().some((run) => run.outcome === null)) return `A run is already under way. ${oneAtATime}`;
    const building = records.repositories().find(({ state }) => state === "building");
    if (building) return `The Cage is being built for ${building.name}. ${oneAtATime}`;
    const proving = records.proofs().find(({ state }) => state === "proving");
    return proving ? `“${proving.task.title}” is being proven. ${oneAtATime}` : null;
  }

  async function carryOut(id: number, run: Omit<RunPlan, keyof JobPlan>) {
    const finished = await attempt({ ...jobs, ...run });
    // A stopped Perch has closed its records; the Run is filed when it starts again.
    if (!jobs.signal.aborted) records.finish(id, finished);
  }

  async function buildNow(request: Request) {
    const name = String((await request.formData()).get("repository") ?? "").trim();
    if (!isRepositoryName(name)) return html(notice("Name a repository as owner/name."), 400);

    const github = await connect("GitHub");
    if (github instanceof Response) return github;
    const door = await connect(OWN_AGENT.door);
    if (door instanceof Response) return door;

    const busy = whatIsUnderWay();
    if (busy) return html(notice(busy), 409);

    records.beginBuild(name);
    void carryOutBuild(new GitHub(github, name), door.baseUrl);
    return Response.redirect("/", 303);
  }

  async function carryOutBuild(github: GitHub, modelUrl: string) {
    try {
      const built = await buildCage({ ...jobs, empty: options.checkpoint, github, modelUrl, arms: records.arms() });
      if (!jobs.signal.aborted) records.finishBuild(github.repository, built);
    } catch (error) {
      if (jobs.signal.aborted) return;
      const output = error instanceof BuildError ? error.output : "";
      records.failBuild(github.repository, error instanceof Error ? error.message : String(error), output);
    }
  }

  async function makeTask(request: Request) {
    const form = await request.formData();
    const name = String(form.get("repository") ?? "").trim();
    const sha = String(form.get("commit") ?? "");
    if (!isRepositoryName(name)) return html(notice("Name a repository as owner/name."), 400);
    if (!/^[0-9a-f]{40}$/.test(sha)) return html(notice("Name a commit by its full hash."), 400);

    const built = records.repository(name)?.built;
    if (!built) return html(notice(`The Cage hasn't been built for ${name} yet.`), 409);
    const connector = await connect("GitHub");
    if (connector instanceof Response) return connector;
    const github = new GitHub(connector, name);
    const task = await readTask(github, sha, built).catch(sayWhy);
    if (task instanceof Response) return task;
    if (!task) return html(notice("Nothing came before this commit, so a task would have nothing to start from."), 409);

    if (records.proofs().some(({ task: { id }, state }) => id === task.id && state === "proven"))
      return html(notice(`“${task.title}” is already a proven task.`), 409);
    const busy = whatIsUnderWay();
    if (busy) return html(notice(busy), 409);

    records.beginProof(task);
    void carryOutProof(github, task);
    return Response.redirect("/", 303);
  }

  async function carryOutProof(github: GitHub, task: CommitTask) {
    try {
      await cage.stayAwake(COPYING_SECONDS);
      const { pack, fixed } = await packTask(github, task);
      const kit = packedKit(task.testCommand, pack);
      const finding = await prove({ ...jobs, checkpoint: task.checkpoint, kit, fixed: { "start.b64": fixed } });
      if (!jobs.signal.aborted) records.finishProof(task.id, finding, pack);
    } catch (error) {
      if (!jobs.signal.aborted) records.failProof(task.id, error instanceof Error ? error.message : String(error));
    }
  }

  /** What Canary worked out for a repository, as a file the Owner can keep. */
  function canaryYml({ params }: Bun.BunRequest<"/repositories/:owner/:name/canary.yml">) {
    const name = `${params.owner}/${params.name}`;
    const built = records.repository(name)?.built;
    if (!built) return html(notice(`The Cage hasn't been built for ${name} yet.`), 404);
    const { install, test, agent, commit, checkpoint, at } = built;
    const text = Bun.YAML.stringify({ repository: name, install, test, agent, commit, checkpoint, built: at }, null, 2);
    return new Response(text + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  function showPage(controls: boolean) {
    const tasks = records.tasks();
    const arms = records.arms();
    const runs = records.runs();
    const found = verdict({
      // No drill is recorded yet, so none of these is one.
      runs: runs.map((run) => ({ ...run, night: nightOf(run), drill: false })),
      backfill: [],
      arms,
      tasks,
      // Each Arm attempts every Task once a Night.
      runsPerNight: tasks.length,
    });
    const owner = controls ? { repositories: records.repositories(), proofs: records.proofs() } : null;
    return html(page({ tasks, arms, runs, verdict: found, nightlyBudget: options.nightlyBudget, owner }));
  }

  function showRun(id: string) {
    const run = records.run(Number(id));
    if (!run) return html(notice("There is no such run."), 404);
    const task = records.tasks().find((t) => t.id === run.task)!;
    const arm = records.arms().find((a) => a.id === run.arm)!;
    return html(runPage({ run, task, arm, artifacts: records.artifacts(run.id) }));
  }

  async function showCandidates(request: Request, server: Bun.Server<undefined>) {
    const repository = new URL(request.url).searchParams.get("repository")?.trim() ?? "";
    if (!isRepositoryName(repository)) return html(notice("Name a repository as owner/name."), 400);
    // Hundreds of commits are read before the first byte goes out.
    server.timeout(request, 120);
    const connector = await connect("GitHub");
    if (connector instanceof Response) return connector;
    const search = await findCandidates(new GitHub(connector, repository)).catch(sayWhy);
    return search instanceof Response ? search : html(candidatesPage(repository, search));
  }

  const shared = {
    "/runs/:id": { GET: (request: Bun.BunRequest<"/runs/:id">) => showRun(request.params.id) },
    "/style.css": { GET: () => asset("style.css") },
    "/page.js": { GET: () => asset("page.js") },
  };
  const missing = () => html(notice("There is nothing here."), 404);

  const pageService = Bun.serve({
    port: options.pagePort,
    routes: { ...shared, "/": { GET: () => showPage(false) } },
    fetch: missing,
  });
  const ownerService = Bun.serve({
    port: options.ownerPort,
    routes: {
      ...shared,
      "/": { GET: () => showPage(true) },
      "/runs": { POST: runNow },
      "/tasks": { POST: makeTask },
      "/candidates": { GET: showCandidates },
      "/repositories": { POST: buildNow },
      "/repositories/:owner/:name/canary.yml": { GET: canaryYml },
    },
    fetch: missing,
  });

  return {
    page: pageService.url.href,
    owner: ownerService.url.href,
    async stop() {
      stopping.abort();
      await Promise.all([pageService.stop(true), ownerService.stop(true)]);
      records.close();
    },
  };
}

/** Tells the Owner what GitHub's trouble was. */
function sayWhy(error: unknown) {
  if (error instanceof GitHubError) return html(notice(error.message), error.status);
  throw error;
}

function html(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function asset(name: string) {
  return new Response(Bun.file(join(import.meta.dir, "../page", name)));
}
