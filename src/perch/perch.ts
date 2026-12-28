import { join } from "node:path";
import { candidatesPage, notice, page, runPage } from "../page/page.ts";
import { setupPage, setupProgressPage, type SeenConnector } from "../page/setup.ts";
import type { Arm } from "./arms.ts";
import type { Cage } from "./cage.ts";
import { BuildError, buildCage } from "./build.ts";
import { findCandidates, type Search } from "./candidates.ts";
import { findConnector } from "./connectors.ts";
import { eachOf } from "./each-of.ts";
import { GitHub, GitHubError, isRepositoryName, ownRepositories } from "./github.ts";
import { likelyCost, planNight, stillFits } from "./planner.ts";
import type { NightSchedule, ScheduleSeen } from "./schedule.ts";
import { Records, type Night, type Run, type Setup, type ToSetUp } from "./records.ts";
import { OWN_AGENT } from "./own-agent.ts";
import { packedKit, writtenKit } from "./kit.ts";
import { prove } from "./prover.ts";
import { attempt, type JobPlan } from "./runner.ts";
import { sing, SONG_SECONDS, wordsOf } from "./song.ts";
import { commitTaskId, packTask, readTask } from "./task-maker.ts";
import type { CommitTask, Task, WrittenTask } from "./tasks.ts";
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
  /** The most a Night may spend, in dollars, until the Owner changes it on the page. */
  nightlyBudget: number;
  /** Where the Owner is, as in "Asia/Kolkata": it says which day a Night belongs to. */
  timeZone: string;
  schedule: NightSchedule;
  /** Checkpoints the Perch itself, records and all. Done after each Night. */
  checkpointPerch(): Promise<void>;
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
/** Enough to make the Song, write down how a Night ended and checkpoint the Perch, which can then sleep. */
const CLOSING_SECONDS = SONG_SECONDS + 60;

/** Longer than reading the schedule takes. The page shows without it when the platform is slow to answer. */
const SCHEDULE_MS = 5000;

/** How many of the Arms the first comparison is between. They are listed with the one being watched first, then the one before it. */
const COMPARED_FIRST = 2;
/** The first comparison's limit is this many times its likely cost, so that a guess that was low doesn't end it halfway. */
const HEADROOM = 2;

/** Where each connector a Run needs is, by name. */
type Doors = Map<string, string>;

/** What it takes to carry out a Night. */
type NightPlan = Pick<Night, "id" | "date" | "budget" | "plan"> & {
  tasks: Task[];
  arms: Arm[];
  doors: Doors;
  /** What to say of a connector that isn't there, without which no Run can be made. */
  missing: string | null;
};

/** Starts the Perch's two services: the page, and the Owner's copy of it with controls. */
export function startPerch(options: PerchOptions): Perch {
  const records = new Records(options.records);
  for (const task of options.tasks) records.saveTask(task);
  for (const arm of options.arms) records.saveArm(arm);
  records.closeInterrupted();
  const stopping = new AbortController();
  const { cage, pollMs, waitSeconds } = options;
  const jobs: JobPlan = { cage, pollMs, waitSeconds, signal: stopping.signal };
  /** The day it is where the Owner is, as in "2026-12-30". */
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: options.timeZone });

  const nightlyBudget = () => records.budget() ?? options.nightlyBudget;

  /** Where a connector is, or the answer that tells the Owner how to connect it. */
  async function connect(name: string) {
    const connector = await findConnector(options.bridge, name);
    if ("missing" in connector) return html(connectNotice(name, connector), 409);
    return connector;
  }

  /** The connectors the Arms and Canary's own agent are reached through. */
  const doorNames = () => [...new Set([...records.arms().map(({ door }) => door), OWN_AGENT.door])];

  /** Where those are, and the first that isn't there. */
  async function findDoors() {
    const doors: Doors = new Map();
    let missing: { name: string; missing: string; link: string } | null = null;
    for (const name of doorNames()) {
      const connector = await findConnector(options.bridge, name);
      if ("baseUrl" in connector) doors.set(name, connector.baseUrl);
      else missing ??= { name, ...connector };
    }
    return { doors, missing };
  }

  /** Has one Run made, and files it. */
  async function makeRun(task: Task, arm: Arm, doors: Doors, when: Pick<Run, "date" | "night">) {
    const [checkpoint, kit] =
      "commit" in task ? [task.checkpoint, packedKit(task.testCommand, records.pack(task.id))] : [options.checkpoint, writtenKit(task)];
    const id = records.begin({ task: task.id, arm: arm.id, ...when });
    const [baseUrl, modelUrl] = [doors.get(arm.door)!, doors.get(OWN_AGENT.door)!];
    const finished = await attempt({ ...jobs, task, kit, arm, baseUrl, modelUrl, checkpoint, name: `run-${id}` });
    // A stopped Perch has closed its records; the Run is filed when it starts again.
    if (!jobs.signal.aborted) records.finish(id, finished);
  }

  /** Starts a Night, for the schedule or because the Owner pressed "Run now". */
  async function startNight(askedBy: "schedule" | "Owner") {
    const tasks = records.tasks();
    if (tasks.length === 0) return html(notice("There are no tasks to run yet."), 409);

    const { doors, missing } = await findDoors();
    // When nobody is there to be told, the Night is recorded with what kept it from running.
    if (missing && askedBy === "Owner") return html(connectNotice(missing.name, missing), 409);

    // The schedule asks again when it gets a 503, so its Night waits for whatever is under way.
    const busy = whatIsUnderWay();
    if (busy) return html(notice(busy), askedBy === "Owner" ? 409 : 503);

    const [arms, budget, date] = [records.arms(), nightlyBudget(), today()];
    const plan = planNight({ tasks, arms, runs: records.runs(), budget });
    const id = records.beginNight({ date, budget, plan });
    void carryOutNight({ id, date, budget, plan, tasks, arms, doors, missing: missing?.missing ?? null });
    return Response.redirect("/", 303);
  }

  async function carryOutNight(night: NightPlan) {
    let end: Pick<Night, "state" | "note">;
    try {
      if (night.missing) throw new Error(night.missing);
      end = { state: "finished", note: await makeRuns(night) };
    } catch (error) {
      end = { state: "incomplete", note: error instanceof Error ? error.message : String(error) };
    }
    const trouble = (error: unknown) => console.error("Closing the Night:", error);
    await cage.stayAwake(CLOSING_SECONDS).catch(trouble);
    if (jobs.signal.aborted) return;
    await makeSong({ ...night, ...end }).catch((error) => console.error("Making the Song:", error));
    if (jobs.signal.aborted) return;
    records.endNight(night.id, end);
    await options.checkpointPerch().catch(trouble);
  }

  /** Has the morning report spoken and keeps it. Without Deepgram there is none. */
  async function makeSong(night: Pick<Night, "id" | "date" | "state">) {
    const deepgram = await findConnector(options.bridge, "Deepgram");
    if ("missing" in deepgram) return;
    const words = wordsOf({ ...findings(), night });
    const audio = await sing(deepgram.baseUrl, words, jobs.signal);
    if (!jobs.signal.aborted) records.saveSong(night.id, words, audio);
  }

  /** The Song of the last Night that ended, as long as it says what the page says now. */
  function songNow(nights: Night[], found: ReturnType<typeof findings>) {
    const night = nights.findLast(({ state }) => state !== "running");
    return night && records.songWords(night.id) === wordsOf({ ...found, night }) ? night.id : null;
  }

  /** Makes a Night's Runs one after another, and says why if it left any out. */
  async function makeRuns({ id, date, budget, plan, tasks, arms, doors }: NightPlan) {
    if (plan.length === 0) return "Not one task fits this budget.";
    for (const [i, planned] of plan.entries()) {
      if (!stillFits(id, plan.slice(i), { arms, runs: records.runs(), budget })) return "The rest no longer fit the budget.";
      const task = tasks.find((t) => t.id === planned.task)!;
      const arm = arms.find((a) => a.id === planned.arm)!;
      await makeRun(task, arm, doors, { date, night: id });
      if (jobs.signal.aborted) return null;
    }
    return null;
  }

  /** There is one Cage, so setup, Nights, Runs, builds and proofs go one at a time. */
  function whatIsUnderWay() {
    const oneAtATime = "There is one computer to run on, so they go one at a time.";
    if (records.setup()?.state === "preparing") return `This Canary is being set up. ${oneAtATime}`;
    if (records.nights().some(({ state }) => state === "running")) return `A night's runs are under way. ${oneAtATime}`;
    if (records.runs().some((run) => run.outcome === null)) return `A run is already under way. ${oneAtATime}`;
    const building = records.repositories().find(({ state }) => state === "building");
    if (building) return `The Cage is being built for ${building.name}. ${oneAtATime}`;
    const proving = records.proofs().find(({ state }) => state === "proving");
    return proving ? `“${proving.task.title}” is being proven. ${oneAtATime}` : null;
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

  const isProven = (task: CommitTask) => records.proofs().some(({ task: { id }, state }) => id === task.id && state === "proven");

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

    if (isProven(task))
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

  /** What setup asks the Owner to connect, and whether they have. */
  async function seeConnectors(): Promise<SeenConnector[]> {
    const wanted = [
      { name: "GitHub", use: "Reads your repositories.", optional: false },
      ...doorNames().map((name) => ({ name, use: "Reaches the models, on your own account.", optional: false })),
      { name: "Deepgram", use: "Gives the canary its Song, the spoken morning report.", optional: true },
    ];
    return Promise.all(wanted.map(async (one) => ({ ...one, state: await findConnector(options.bridge, one.name) })));
  }

  /** The last search for candidates, so that one screen after another doesn't read the same commits again. */
  let lastSearch: { repository: string; search: Search } | null = null;

  async function searchOnce(github: GitHub) {
    if (lastSearch?.repository === github.repository) return lastSearch.search;
    const search = await findCandidates(github);
    lastSearch = { repository: github.repository, search };
    return search;
  }

  const comparedFirst = () => records.arms().slice(0, COMPARED_FIRST);

  /** What one comparison of some commits may cost with the Arms that are compared first. */
  function costOfComparing(repository: string, commits: string[]) {
    const arms = comparedFirst();
    const runs = commits.flatMap((sha) => arms.map((arm) => ({ task: commitTaskId(repository, sha), arm: arm.id })));
    const cost = likelyCost(runs, { arms, runs: records.runs(), budget: Infinity });
    // Up to a whole cent, but not for the hair that sums of fractions are off by.
    return Math.ceil(cost * 100 - 1e-6) / 100;
  }

  /** The latest setup. One whose first comparison compared nothing, or was cut short, counts as stopped, so that it can be started again. */
  function setupNow(): Setup | null {
    const setup = records.setup();
    const night = setup && records.nights().find(({ id }) => id === setup.night);
    if (!night || night.state === "running") return setup;
    const runs = records.runs().filter((run) => run.night === night.id);
    const counted = (planned: { task: string; arm: string }) =>
      runs.some(({ task, arm, cause }) => task === planned.task && arm === planned.arm && cause !== "ours");
    const isCompared = night.plan.some(({ task }) => night.plan.filter((one) => one.task === task).every(counted));
    return isCompared && runs.length === night.plan.length ? setup : { ...setup, state: "stopped", note: night.note };
  }

  /** The setup screen. Which steps are open is in its address, so nothing is kept until the Owner presses Start. */
  async function showSetup(request: Request, server: Bun.Server<undefined>) {
    server.timeout(request, 120);
    const asked = new URL(request.url).searchParams;
    const connectors = await seeConnectors();
    const setup = setupNow();
    if (setup && (setup.state !== "stopped" || asked.size === 0)) return html(showProgress(setup, connectors));

    const github = connectors.find(({ name }) => name === "GitHub")!.state;
    if (asked.size === 0) return html(setupPage({ connectors }));
    if ("missing" in github || connectors.some(({ optional, state }) => !optional && "missing" in state)) return Response.redirect("/setup", 303);

    try {
      const repository = asked.get("repository");
      if (repository === null) return html(setupPage({ connectors, repositories: await ownRepositories(github) }));
      if (!isRepositoryName(repository)) return html(notice("Name a repository as owner/name.", TO_SETUP), 400);

      const choosing = asked.get("step") !== "start";
      if (choosing) lastSearch = null;
      const search = await searchOnce(new GitHub(github, repository));
      const ticked = choosing ? null : ticks(search, asked).map(({ sha }) => sha);
      const chosen = { repository, search, ticked };
      if (!ticked?.length) return html(setupPage({ connectors, chosen }));
      const cost = costOfComparing(repository, ticked);
      const start = {
        cost,
        limit: cost * HEADROOM,
        nightlyBudget: dollarsIn(asked, "budget") ?? nightlyBudget(),
        arms: comparedFirst(),
      };
      return html(setupPage({ connectors, chosen, start }));
    } catch (error) {
      return sayWhy(error, TO_SETUP);
    }
  }

  function showProgress(setup: Setup, connectors: SeenConnector[]) {
    const all = records.proofs();
    const proofs = setup.candidates.map(({ sha }) => all.find(({ task }) => task.id === commitTaskId(setup.repository, sha)) ?? null);
    const night = records.nights().find(({ id }) => id === setup.night);
    const comparison = night && {
      night,
      runs: records.runs().filter((run) => run.night === night.id),
      arms: records.arms().filter(({ id }) => night.plan.some(({ arm }) => arm === id)),
    };
    return setupProgressPage({ connectors, setup, proofs, repository: records.repository(setup.repository), comparison: comparison ?? null });
  }

  /** What the Owner's Start does: the first comparison, once the Cage is built and the Tasks are proven. */
  async function startSetup(request: Request, server: Bun.Server<undefined>) {
    server.timeout(request, 120);
    const form = await request.formData();
    const repository = String(form.get("repository") ?? "");
    if (!isRepositoryName(repository)) return html(notice("Name a repository as owner/name.", TO_SETUP), 400);
    const [first, nightly] = [dollarsIn(form, "first"), dollarsIn(form, "budget")];
    if (!first || !nightly) return html(notice("Give both sums in dollars, one cent or more.", TO_SETUP), 400);

    const connector = await connect("GitHub");
    if (connector instanceof Response) return connector;
    const { doors, missing } = await findDoors();
    if (missing) return html(connectNotice(missing.name, missing), 409);

    const github = new GitHub(connector, repository);
    const search = await searchOnce(github).catch((error) => sayWhy(error, TO_SETUP));
    if (search instanceof Response) return search;
    const candidates = ticks(search, form);
    if (candidates.length === 0) return html(notice("Tick at least one commit.", TO_SETUP), 400);
    // The commits may have been read again since they were ticked.
    if (candidates.length < new Set(form.getAll("commit")).size)
      return html(notice("Some of the commits you ticked are no longer among the candidates. Look at the tasks again.", TO_SETUP), 409);
    const least = costOfComparing(repository, [candidates[0]!.sha]);
    if (first < least)
      return html(notice(`The first comparison needs at least $${least.toFixed(2)}, which is what comparing on one task may cost.`, TO_SETUP), 400);

    if (setupNow()?.state === "started") return html(notice("This Canary is already set up."), 409);
    const busy = whatIsUnderWay();
    if (busy) return html(notice(busy, TO_SETUP), 409);

    const setup = { repository, candidates, budget: first };
    forgetEarlierTry(setup);
    records.saveBudget(nightly);
    records.beginSetup(setup);
    void carryOutSetup(setup, github, doors.get(OWN_AGENT.door)!);
    return Response.redirect("/setup", 303);
  }

  /** Leaves nothing of an earlier try but proven Tasks that are chosen again: the others would run every Night, or look proven too soon. */
  function forgetEarlierTry(setup: ToSetUp) {
    const idsOf = ({ repository, candidates }: ToSetUp) => candidates.map(({ sha }) => commitTaskId(repository, sha));
    const [chosen, earlier] = [idsOf(setup), records.setup()];
    const proven = new Set(records.proofs().flatMap(({ task, state }) => (state === "proven" ? [task.id] : [])));
    const unchosen = earlier ? idsOf(earlier).filter((id) => !chosen.includes(id)) : [];
    records.forgetTasks([...unchosen, ...chosen.filter((id) => !proven.has(id))]);
  }

  async function carryOutSetup(setup: ToSetUp, github: GitHub, modelUrl: string) {
    try {
      const night = await prepare(setup, github, modelUrl);
      if (night) await carryOutNight(night);
    } catch (error) {
      if (!jobs.signal.aborted) records.stopSetup(error instanceof Error ? error.message : String(error));
    }
  }

  /** Builds the Cage, proves the Tasks and begins the first comparison. What an earlier try got done isn't done again. */
  async function prepare({ repository, candidates, budget }: ToSetUp, github: GitHub, modelUrl: string) {
    if (records.repository(repository)?.state !== "built") {
      records.beginBuild(repository);
      await carryOutBuild(github, modelUrl);
      if (jobs.signal.aborted) return null;
    }
    const { state, note, built } = records.repository(repository)!;
    if (state !== "built") throw new Error(note!);

    // Read before any is proven, so that trouble with GitHub shows early.
    const read = (await eachOf(candidates, ({ sha }) => readTask(github, sha, built!))).filter((task) => task !== null);
    for (const task of read) {
      if (jobs.signal.aborted) return null;
      if (isProven(task)) continue;
      records.beginProof(task);
      await carryOutProof(github, task);
    }
    if (jobs.signal.aborted) return null;
    const tasks = records.tasks().filter(({ id }) => read.some((task) => task.id === id));
    if (tasks.length === 0) {
      const wasRejected = records.proofs().some(({ task: { id }, state }) => state === "rejected" && read.some((task) => task.id === id));
      throw new Error(
        wasRejected
          ? "None of these commits makes a fair task, so there is nothing to compare on. Beside each is what was found."
          : "Canary couldn't find out whether these commits make fair tasks. That is no fault of theirs: beside each is what went wrong.",
      );
    }

    const { doors, missing } = await findDoors();
    if (jobs.signal.aborted) return null;
    if (missing) throw new Error(missing.missing);
    const [arms, date] = [comparedFirst(), today()];
    const plan = planNight({ tasks, arms, runs: records.runs(), budget });
    const id = records.beginNight({ date, budget, plan });
    records.finishSetup(id);
    return { id, date, budget, plan, tasks, arms, doors, missing: null };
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

  async function readSchedule(): Promise<ScheduleSeen> {
    try {
      const late = Bun.sleep(SCHEDULE_MS).then(() => Promise.reject(new Error("The platform took too long to answer.")));
      return await Promise.race([options.schedule.read(), late]);
    } catch (error) {
      console.error("Reading the schedule:", error);
      return "unreadable";
    }
  }

  /** Changes what a Night may spend. One under way keeps the budget it began with. */
  async function changeBudget(request: Request) {
    const budget = dollarsIn(await request.formData(), "budget");
    if (!budget) return html(notice("Give the nightly budget in dollars, one cent or more."), 400);
    records.saveBudget(budget);
    return Response.redirect("/", 303);
  }

  async function changeRunTime(request: Request, server: Bun.Server<undefined>) {
    const time = String((await request.formData()).get("time"));
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return html(notice("Give the run time as hours and minutes, like 02:30."), 400);
    // The platform can be slow to answer.
    server.timeout(request, 120);
    try {
      await options.schedule.setTime(time);
    } catch (error) {
      return html(notice(`The run time couldn't be changed: ${error instanceof Error ? error.message : error}`), 502);
    }
    return Response.redirect("/", 303);
  }

  /** Everything seen so far, and what it comes to. */
  function findings() {
    const tasks = records.tasks();
    const arms = records.arms();
    const runs = records.runs();
    const budget = nightlyBudget();
    // Each Arm attempts each Task of the plan once.
    const tasksTonight = planNight({ tasks, arms, runs, budget }).length / arms.length;
    const found = verdict({
      // No drill is recorded yet, so none of these is one.
      runs: runs.map((run) => ({ ...run, night: run.date, drill: false })),
      backfill: [],
      arms,
      tasks,
      runsPerNight: tasksTonight,
    });
    return { tasks, arms, runs, tasksTonight, nightlyBudget: budget, verdict: found };
  }

  /** The page, with the controls and what only the Owner sees when it is for them. */
  function showPage(forOwner: { schedule: ScheduleSeen } | null) {
    const found = findings();
    const nights = records.nights();
    const song = songNow(nights, found);
    const owner = forOwner ? { ...forOwner, setup: setupNow(), repositories: records.repositories(), proofs: records.proofs() } : null;
    return html(page({ ...found, nights, song, owner }));
  }

  function showRun(id: string) {
    const run = records.run(Number(id));
    if (!run) return html(notice("There is no such run."), 404);
    const task = records.tasks().find((t) => t.id === run.task)!;
    const arm = records.arms().find((a) => a.id === run.arm)!;
    return html(runPage({ run, task, arm, artifacts: records.artifacts(run.id) }));
  }

  function playSong({ params, headers }: Bun.BunRequest<"/songs/:night">) {
    const audio = records.songAudio(Number(params.night));
    return audio ? inParts(audio, "audio/mpeg", headers.get("range")) : html(notice("There is no such song."), 404);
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
    "/songs/:night": { GET: playSong },
    "/style.css": { GET: () => asset("style.css") },
    "/page.js": { GET: () => asset("page.js") },
  };
  const missing = () => html(notice("There is nothing here."), 404);

  const pageService = Bun.serve({
    port: options.pagePort,
    routes: { ...shared, "/": { GET: () => showPage(null) } },
    fetch: missing,
  });
  const ownerService = Bun.serve({
    port: options.ownerPort,
    routes: {
      ...shared,
      "/": { GET: async () => showPage({ schedule: await readSchedule() }) },
      "/setup": { GET: showSetup, POST: ownersOwn(startSetup) },
      "/runs": { POST: ownersOwn(() => startNight("Owner")) },
      "/nights": { POST: ownersOwn(() => startNight("schedule")) },
      "/budget": { POST: ownersOwn(changeBudget) },
      "/run-time": { POST: ownersOwn(changeRunTime) },
      "/tasks": { POST: ownersOwn(makeTask) },
      "/candidates": { GET: showCandidates },
      "/repositories": { POST: ownersOwn(buildNow) },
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

/** Refuses an action asked for by another site's page: a browser signed in to Fly would carry the Owner's login along. */
type Action = (request: Request, server: Bun.Server<undefined>) => Promise<Response>;
function ownersOwn(action: Action): Action {
  return async (request, server) =>
    isFromElsewhere(request) ? html(notice("Only the Owner's own page can ask for this."), 403) : action(request, server);
}

/** The schedule's own request has neither header. */
function isFromElsewhere({ headers }: Request) {
  const site = headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = headers.get("origin");
  return origin !== null && URL.parse(origin)?.host !== headers.get("host");
}

const TO_SETUP = { text: "Back to setup", href: "/setup?step=repository" };

/** The candidates of a search that are ticked in a form. */
function ticks({ best, others }: Search, form: FormData | URLSearchParams) {
  const ticked = form.getAll("commit");
  return [...best, ...others].filter(({ sha }) => ticked.includes(sha));
}

/** A sum of dollars somebody typed, to the cent, or null if it isn't one. */
function dollarsIn(form: FormData | URLSearchParams, name: string) {
  const sum = Math.round(Number(form.get(name)) * 100) / 100;
  return sum > 0 && sum < Infinity ? sum : null;
}

/** Tells the Owner what GitHub's trouble was. */
function sayWhy(error: unknown, link?: { text: string; href: string }) {
  if (error instanceof GitHubError) return html(notice(error.message, link), error.status);
  throw error;
}

const HTML_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  // Another site can't show the Owner's controls inside its own page and have them pressed there.
  "content-security-policy": "frame-ancestors 'self'",
};

/** Tells the Owner what isn't connected, with the link that connects it. */
function connectNotice(name: string, { missing, link }: { missing: string; link: string }) {
  return notice(missing, { text: `Connect ${name}`, href: link });
}

function html(body: string, status = 200) {
  return new Response(body, { status, headers: HTML_HEADERS });
}

/** Answers with the part of a file that was asked for. Safari plays no sound from a server that can't. */
function inParts(file: Uint8Array<ArrayBuffer>, type: string, range: string | null) {
  const headers = { "content-type": type, "accept-ranges": "bytes" };
  const [, first, last] = range?.match(/^bytes=(\d+)-(\d*)$/) ?? [];
  const from = Number(first);
  const to = Math.min(last ? Number(last) : Infinity, file.length - 1);
  // Any other way of asking may be answered with the whole file.
  if (!first || from > to) return new Response(file, { headers });
  return new Response(file.slice(from, to + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${from}-${to}/${file.length}` } });
}

function asset(name: string) {
  return new Response(Bun.file(join(import.meta.dir, "../page", name)));
}
