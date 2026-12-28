import { join } from "node:path";
import { candidatesPage, notice, page, runPage } from "../page/page.ts";
import { CURRENT, type Arm } from "./arms.ts";
import type { Cage } from "./cage.ts";
import { findCandidates } from "./candidates.ts";
import { findConnector } from "./connectors.ts";
import { GitHub, GitHubError, isRepositoryName } from "./github.ts";
import { Records } from "./records.ts";
import { attempt } from "./runner.ts";
import type { Task } from "./tasks.ts";

export type PerchOptions = {
  cage: Cage;
  /** The platform's bridge, where the connector gateway is. */
  bridge: string;
  /** Where the SQLite file is. */
  records: string;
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

  async function runNow(request: Request) {
    const form = await request.formData();
    const task = records.tasks().find((t) => t.id === form.get("task"));
    const arm = records.arms().find((a) => a.id === form.get("arm"));
    if (!task || !arm) return html(notice("There is no such task or agent."), 404);

    const door = await findConnector(options.bridge, arm.door);
    if ("missing" in door) return html(notice(door.missing, { text: `Connect ${arm.door}`, href: door.link }), 409);

    if (records.runs().some((run) => run.outcome === null))
      return html(notice("A run is already under way. There is one computer to run on, so they go one at a time."), 409);

    void carryOut(records.begin(task.id, arm.id), task, arm, door.baseUrl);
    return Response.redirect("/", 303);
  }

  async function carryOut(id: number, task: Task, arm: Arm, baseUrl: string) {
    const { cage, checkpoint, pollMs, waitSeconds } = options;
    const { signal } = stopping;
    const finished = await attempt({ cage, checkpoint, pollMs, waitSeconds, signal, task, arm, baseUrl, name: `run-${id}` });
    // A stopped Perch has closed its records; the Run is filed when it starts again.
    if (!signal.aborted) records.finish(id, finished);
  }

  function showPage(controls: boolean) {
    return html(page({ tasks: records.tasks(), arms: records.arms(), runs: records.runs(), controls }));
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
    const connector = await findConnector(options.bridge, "GitHub");
    if ("missing" in connector) return html(notice(connector.missing, { text: "Connect GitHub", href: connector.link }), 409);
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
