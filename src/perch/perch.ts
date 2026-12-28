import { join } from "node:path";
import { candidatesPage, notice, page, runPage } from "../page/page.ts";
import { CURRENT } from "./arms.ts";
import type { Cage } from "./cage.ts";
import { BuildError, buildCage } from "./build.ts";
import { findCandidates } from "./candidates.ts";
import { findConnector } from "./connectors.ts";
import { GitHub, GitHubError, isRepositoryName } from "./github.ts";
import { Records } from "./records.ts";
import { OWN_AGENT } from "./own-agent.ts";
import { attempt, type JobPlan, type RunPlan } from "./runner.ts";
import type { Task } from "./tasks.ts";

export type PerchOptions = {
  cage: Cage;
  /** The platform's bridge, where the connector gateway is. */
  bridge: string;
  /** Where the SQLite file is. */
  records: string;
  /** The Cage with no repository in it. */
  checkpoint: string;
  tasks: Task[];
  pagePort: number;
  ownerPort: number;
  /** How often to ask the Cage whether a job has ended. */
  pollMs: number;
  /** The longest to wait for a job, if not the job's own limit. */
  waitSeconds?: number;
};

export type Perch = { page: string; owner: string; stop(): Promise<void> };

/** Starts the Perch's two services: the page, and the Owner's copy of it with controls. */
export function startPerch(options: PerchOptions): Perch {
  const records = new Records(options.records);
  for (const task of options.tasks) records.saveTask(task);
  records.saveArm(CURRENT);
  records.closeInterrupted();
  const stopping = new AbortController();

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

    const checkpoint = task.repository ? records.repository(task.repository)?.built?.checkpoint : options.checkpoint;
    if (!checkpoint) return html(notice(`The Cage hasn't been built for ${task.repository} yet.`), 409);

    const busy = whatIsUnderWay();
    if (busy) return html(notice(busy), 409);

    const id = records.begin(task.id, arm.id);
    void carryOut(id, { task, arm, baseUrl: door.baseUrl, modelUrl: ownDoor.baseUrl, checkpoint, name: `run-${id}` });
    return Response.redirect("/", 303);
  }

  /** There is one Cage, so Runs and builds go one at a time. */
  function whatIsUnderWay() {
    const oneAtATime = "There is one computer to run on, so they go one at a time.";
    if (records.runs().some((run) => run.outcome === null)) return `A run is already under way. ${oneAtATime}`;
    const building = records.repositories().find(({ state }) => state === "building");
    return building ? `The Cage is being built for ${building.name}. ${oneAtATime}` : null;
  }

  async function carryOut(id: number, run: Omit<RunPlan, keyof JobPlan>) {
    const { cage, pollMs, waitSeconds } = options;
    const { signal } = stopping;
    const finished = await attempt({ cage, pollMs, waitSeconds, signal, ...run });
    // A stopped Perch has closed its records; the Run is filed when it starts again.
    if (!signal.aborted) records.finish(id, finished);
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
    const { cage, checkpoint: empty, pollMs, waitSeconds } = options;
    const { signal } = stopping;
    try {
      const built = await buildCage({ cage, empty, pollMs, waitSeconds, signal, github, modelUrl, arms: records.arms() });
      if (!signal.aborted) records.finishBuild(github.repository, built);
    } catch (error) {
      if (signal.aborted) return;
      const output = error instanceof BuildError ? error.output : "";
      records.failBuild(github.repository, error instanceof Error ? error.message : String(error), output);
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
    return html(page({ tasks: records.tasks(), arms: records.arms(), runs: records.runs(), repositories: controls && records.repositories() }));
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
    try {
      const search = await findCandidates(new GitHub(connector, repository));
      return html(candidatesPage(repository, search));
    } catch (error) {
      if (error instanceof GitHubError) return html(notice(error.message), error.status);
      throw error;
    }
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

function html(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function asset(name: string) {
  return new Response(Bun.file(join(import.meta.dir, "../page", name)));
}
