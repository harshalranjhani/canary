import { Database } from "bun:sqlite";
import type { Arm } from "./arms.ts";
import type { Built } from "./build.ts";
import type { Candidate } from "./candidates.ts";
import type { Finished } from "./runner.ts";
import type { Pack } from "./kit.ts";
import type { Finding } from "./prover.ts";
import type { CommitTask, Task } from "./tasks.ts";
import type { Tally } from "./verdict.ts";

/** What is known of any Run, whether or not it was part of a drill. */
export type AnyRun = {
  id: number;
  task: string;
  startedAt: string;
  /** Null while the Run is still going. */
  outcome: Finished["outcome"] | null;
  cause: Finished["cause"];
  note: string | null;
  turns: number | null;
  tokensIn: number | null;
  tokensCached: number | null;
  tokensOut: number | null;
  seconds: number | null;
  cost: number | null;
  model: string | null;
  upstream: string | null;
};

export type Run = AnyRun & {
  arm: string;
  /** The day it began where the Owner is, or, in a Night, the day the Night did. */
  date: string;
  /** The Night that planned it. Null for one made outside a Night. */
  night: number | null;
};

/** A Run made by the weaker model. These are kept apart, so that nothing is ever judged by them. */
export type DrillRun = AnyRun & { drill: number; endedAt: string | null };

/** One press of "Make the model worse". */
export type Drill = {
  id: number;
  startedAt: string;
  endedAt: string | null;
  /** The day it began where the Owner is, as in "2026-12-30". */
  date: string;
  askedBy: "Owner" | "Visitor";
  /** The Arm whose model was swapped, and what it was made into. The Arm in the records never changes. */
  real: Arm;
  weaker: Arm;
  /** What the drill's pass rate is held against: the Arm's Baseline, or its Runs so far while that isn't in. */
  baseline: Tally & { isIn: boolean };
  /** The Task of each Run, and how many seconds the agent gets for it. */
  plan: { task: string; seconds: number }[];
  state: "running" | "finished" | "failed";
  /** What went wrong, if something did. */
  note: string | null;
};

export type Night = {
  id: number;
  startedAt: string;
  /** The day it began where the Owner is, as in "2026-12-30". */
  date: string;
  /** The most it may spend, in dollars. */
  budget: number;
  /** The Runs it is to make, by the ids of their Task and Arm, in order. */
  plan: { task: string; arm: string }[];
  /** "incomplete" when something other than its budget kept it from its plan. */
  state: "running" | "finished" | "incomplete";
  /** What there is to say about how it ended. */
  note: string | null;
};

export type Artifacts = { transcript: string; diff: string; testOutput: string };

/** A repository of the Owner's, and how the Cage was last built for it. */
export type Repository = {
  name: string;
  /** The latest try at building. A failed one leaves what an earlier one found out in use. */
  state: "building" | "built" | "failed";
  /** Why the latest try failed, and what the Cage printed. */
  note: string | null;
  output: string | null;
  /** As GitHub last said, or true while it hasn't. */
  isPrivate: boolean;
  /** Null until the Cage has been built once. */
  built: (Built & { at: string }) | null;
};

/** A Task made from a commit, and whether it was found to be fair. */
export type Proof = {
  task: CommitTask;
  /** "failed" when Canary couldn't find out, which says nothing about the commit. */
  state: "proving" | Finding["state"] | "failed";
  /** What was found, or what went wrong, and what the tests printed. */
  note: string | null;
  output: string | null;
};

/** What the Owner started at the end of setup, and how far it has come. */
export type Setup = {
  repository: string;
  /** The commits to make Tasks of. */
  candidates: Candidate[];
  /** The most the first comparison may spend, in dollars. */
  budget: number;
  /** "started" once the first comparison has begun, which `night` then is. */
  state: "preparing" | "stopped" | "started";
  /** Why it stopped. */
  note: string | null;
  night: number | null;
};

/** What the Owner chose in setup. */
export type ToSetUp = Pick<Setup, "repository" | "candidates" | "budget">;
/** How a Run ended: the same for one of a drill's. */
const ENDING = `outcome text, cause text, note text,
    turns integer, tokensIn integer, tokensCached integer, tokensOut integer,
    seconds real, cost real, model text, upstream text`;

const SCHEMA = `
  create table if not exists repos (
    name text primary key collate nocase, -- as GitHub has it
    state text not null, note text, output text,
    install text, test text, checkpoint text, private integer, "commit" text, agent text, builtAt text
  );
  create table if not exists tasks (id text primary key, definition text not null);
  create table if not exists proofs ( -- one for each Task made from a commit
    task text primary key references tasks (id),
    state text not null, note text, output text,
    "start" text, tests text, testFiles text -- the Task's files, once it is proven
  );
  create table if not exists arms (id text primary key, definition text not null);
  create table if not exists nights (
    id integer primary key autoincrement,
    startedAt text not null, date text not null,
    budget real not null, plan text not null,
    state text not null, note text
  );
  create table if not exists songs (
    night integer primary key references nights (id),
    words text not null, audio blob not null
  );
  create table if not exists runs (
    id integer primary key autoincrement,
    task text not null references tasks (id),
    arm text not null references arms (id),
    startedAt text not null, date text not null,
    night integer references nights (id),
    ${ENDING}
  );
  create table if not exists artifacts (
    run integer primary key references runs (id),
    transcript text not null, diff text not null, testOutput text not null
  );
  create table if not exists setups (
    id integer primary key autoincrement,
    startedAt text not null, repository text not null, candidates text not null, budget real not null,
    state text not null, note text, night integer references nights (id)
  );
  create table if not exists drills (
    id integer primary key autoincrement,
    startedAt text not null, endedAt text, date text not null, askedBy text not null,
    definition text not null, -- the models, the baseline and the plan
    state text not null, note text
  );
  create table if not exists drillRuns (
    id integer primary key autoincrement,
    drill integer not null references drills (id),
    task text not null references tasks (id),
    startedAt text not null, endedAt text,
    ${ENDING}
  );
  create table if not exists drillArtifacts (
    run integer primary key references drillRuns (id),
    transcript text not null, diff text not null, testOutput text not null
  );
  create table if not exists settings (name text primary key, value not null); -- what the Owner changed
`;

type DrillDefinition = Pick<Drill, "real" | "weaker" | "baseline" | "plan">;

/** Everything Canary remembers, in one SQLite file on the Perch. */
export class Records {
  private db: Database;

  constructor(path: string) {
    this.db = new Database(path, { create: true, strict: true });
    this.db.run("pragma journal_mode = wal");
    this.db.run("pragma foreign_keys = on");
    this.db.run(SCHEMA);
  }

  saveTask(task: Task) {
    this.saveDefinition("tasks", task);
  }

  saveArm(arm: Arm) {
    this.saveDefinition("arms", arm);
  }

  /** The Tasks that Runs can be made of: the proven ones, and any written by hand. */
  tasks() {
    const unfair = new Set(this.proofs().flatMap(({ state, task }) => (state === "proven" ? [] : [task.id])));
    return this.definitions<Task>("tasks").filter(({ id }) => !unfair.has(id));
  }

  proofs(): Proof[] {
    const rows = this.db
      .query("select definition, state, note, output from proofs join tasks on tasks.id = proofs.task order by tasks.rowid")
      .all() as (Omit<Proof, "task"> & { definition: string })[];
    return rows.map(({ definition, ...proof }) => ({ task: JSON.parse(definition), ...proof }));
  }

  beginProof(task: CommitTask) {
    this.db.transaction(() => {
      this.saveTask(task);
      this.db.query("insert or replace into proofs (task, state) values (?, 'proving')").run(task.id);
    })();
  }

  /** Keeps what was found, and the Task's files if it can be used. */
  finishProof(task: string, { state, note, output }: Finding, pack: Pack) {
    const { start, tests, testFiles } = pack;
    const files = state === "proven" ? [start, tests, JSON.stringify(testFiles)] : [null, null, null];
    this.db
      .query(`update proofs set state = ?, note = ?, output = ?, "start" = ?, tests = ?, testFiles = ? where task = ?`)
      .run(state, note, output, ...files, task);
  }

  failProof(task: string, note: string) {
    this.db.query("update proofs set state = 'failed', note = ? where task = ?").run(note, task);
  }

  /** Forgets Tasks made from commits, but for those with Runs: what the Runs were of has to stay known. */
  forgetTasks(ids: string[]) {
    this.db.transaction(() => {
      for (const id of ids)
        if (!this.db.query("select 1 from runs where task = ?").get(id)) {
          this.db.query("delete from proofs where task = ?").run(id);
          this.db.query("delete from tasks where id = ?").run(id);
        }
    })();
  }

  /** The files of a proven Task. */
  pack(task: string): Pack {
    const { testFiles, ...files } = this.db.query(`select "start", tests, testFiles from proofs where task = ?`).get(task) as any;
    return { ...files, testFiles: JSON.parse(testFiles) };
  }

  arms() {
    return this.definitions<Arm>("arms");
  }

  runs() {
    return this.db.query("select * from runs order by id").all() as Run[];
  }

  run(id: number) {
    return this.db.query("select * from runs where id = ?").get(id) as Run | null;
  }

  artifacts(run: number) {
    return this.db.query("select transcript, diff, testOutput from artifacts where run = ?").get(run) as Artifacts | null;
  }

  nights(): Night[] {
    const rows = this.db.query("select * from nights order by id").all() as (Omit<Night, "plan"> & { plan: string })[];
    return rows.map((row) => ({ ...row, plan: JSON.parse(row.plan) }));
  }

  beginNight({ date, budget, plan }: Pick<Night, "date" | "budget" | "plan">) {
    const { lastInsertRowid } = this.db
      .query("insert into nights (startedAt, date, budget, plan, state) values (?, ?, ?, ?, 'running')")
      .run(new Date().toISOString(), date, budget, JSON.stringify(plan));
    return Number(lastInsertRowid);
  }

  endNight(id: number, { state, note }: Pick<Night, "state" | "note">) {
    this.db.query("update nights set state = ?, note = ? where id = ?").run(state, note, id);
  }

  saveSong(night: number, words: string, audio: Uint8Array) {
    this.db.query("insert into songs (night, words, audio) values (?, ?, ?)").run(night, words, audio);
  }

  /** What a Night's Song says, or null when it has no Song. */
  songWords(night: number) {
    const row = this.db.query("select words from songs where night = ?").get(night) as { words: string } | null;
    return row?.words ?? null;
  }

  /** A Night's Song, as MP3. */
  songAudio(night: number) {
    const row = this.db.query("select audio from songs where night = ?").get(night) as { audio: Uint8Array<ArrayBuffer> } | null;
    return row?.audio ?? null;
  }

  begin({ task, arm, date, night }: Pick<Run, "task" | "arm" | "date" | "night">) {
    const { lastInsertRowid } = this.db
      .query("insert into runs (task, arm, startedAt, date, night) values (?, ?, ?, ?, ?)")
      .run(task, arm, new Date().toISOString(), date, night);
    return Number(lastInsertRowid);
  }

  finish(id: number, finished: Finished) {
    this.fileRun("runs", "artifacts", id, finished);
  }

  drills(): Drill[] {
    const rows = this.db.query("select * from drills order by id").all() as (Omit<Drill, keyof DrillDefinition> & { definition: string })[];
    return rows.map(({ definition, ...drill }) => ({ ...drill, ...(JSON.parse(definition) as DrillDefinition) }));
  }

  beginDrill({ date, askedBy, ...definition }: DrillDefinition & Pick<Drill, "date" | "askedBy">) {
    const { lastInsertRowid } = this.db
      .query("insert into drills (startedAt, date, askedBy, definition, state) values (?, ?, ?, ?, 'running')")
      .run(new Date().toISOString(), date, askedBy, JSON.stringify(definition));
    return Number(lastInsertRowid);
  }

  endDrill(id: number, { state, note }: Pick<Drill, "state" | "note">) {
    this.db.query("update drills set state = ?, note = ?, endedAt = ? where id = ?").run(state, note, new Date().toISOString(), id);
  }

  drillRuns() {
    return this.db.query("select * from drillRuns order by id").all() as DrillRun[];
  }

  drillArtifacts(run: number) {
    return this.db.query("select transcript, diff, testOutput from drillArtifacts where run = ?").get(run) as Artifacts | null;
  }

  beginDrillRun(drill: number, task: string) {
    const { lastInsertRowid } = this.db
      .query("insert into drillRuns (drill, task, startedAt) values (?, ?, ?)")
      .run(drill, task, new Date().toISOString());
    return Number(lastInsertRowid);
  }

  finishDrillRun(id: number, finished: Finished) {
    this.db.transaction(() => {
      this.fileRun("drillRuns", "drillArtifacts", id, finished);
      this.db.query("update drillRuns set endedAt = ? where id = ?").run(new Date().toISOString(), id);
    })();
  }

  private fileRun(runs: "runs" | "drillRuns", artifacts: "artifacts" | "drillArtifacts", id: number, finished: Finished) {
    const { outcome, cause, note, numbers, seconds, transcript, diff, testOutput } = finished;
    const { models, upstreams, ...counts } = numbers;
    this.db.transaction(() => {
      this.db
        .query(
          `update ${runs} set outcome = $outcome, cause = $cause, note = $note, turns = $turns, tokensIn = $tokensIn, tokensCached = $tokensCached,
             tokensOut = $tokensOut, seconds = $seconds, cost = $cost, model = $model, upstream = $upstream
           where id = $id`,
        )
        .run({ id, outcome, cause, note, seconds, ...counts, model: models.join(", "), upstream: upstreams.join(", ") });
      this.db
        .query(`insert into ${artifacts} (run, transcript, diff, testOutput) values (?, ?, ?, ?)`)
        .run(id, transcript, diff, testOutput);
    })();
  }

  /** The most a Night may spend, in dollars, or null while the Owner hasn't changed it. */
  budget() {
    return this.setting<number>("budget");
  }

  saveBudget(budget: number) {
    this.saveSetting("budget", budget);
  }

  /** The model the drill swaps in, or null while the Owner hasn't chosen one. */
  weakerModel() {
    return this.setting<string>("weakerModel");
  }

  visitorsMayDrill() {
    return this.setting<number>("visitorsMayDrill") === 1;
  }

  saveDrillSettings(weakerModel: string, visitorsMayDrill: boolean) {
    this.db.transaction(() => {
      this.saveSetting("weakerModel", weakerModel);
      this.saveSetting("visitorsMayDrill", Number(visitorsMayDrill));
    })();
  }

  private setting<T>(name: string) {
    const row = this.db.query("select value from settings where name = ?").get(name) as { value: T } | null;
    return row && row.value;
  }

  private saveSetting(name: string, value: string | number) {
    this.db.query("insert or replace into settings values (?, ?)").run(name, value);
  }

  /** The latest setup, or null when the Owner has never started one. */
  setup(): Setup | null {
    const row = this.db.query("select * from setups order by id desc limit 1").get() as any;
    return row && { ...row, candidates: JSON.parse(row.candidates) };
  }

  beginSetup({ repository, candidates, budget }: ToSetUp) {
    this.db
      .query("insert into setups (startedAt, repository, candidates, budget, state) values (?, ?, ?, ?, 'preparing')")
      .run(new Date().toISOString(), repository, JSON.stringify(candidates), budget);
  }

  stopSetup(note: string) {
    this.db.query("update setups set state = 'stopped', note = ? where state = 'preparing'").run(note);
  }

  /** Setup ends where its first comparison begins. */
  finishSetup(night: number) {
    this.db.query("update setups set state = 'started', night = ? where state = 'preparing'").run(night);
  }

  repositories(): Repository[] {
    const rows = this.db.query("select * from repos order by rowid").all() as any[];
    return rows.map(({ name, state, note, output, builtAt, private: isPrivate, ...built }) => ({
      ...{ name, state, note, output, isPrivate: isPrivate !== 0 },
      built: builtAt && { ...built, at: builtAt },
    }));
  }

  repository(name: string) {
    return this.repositories().find((repository) => repository.name.toLowerCase() === name.toLowerCase()) ?? null;
  }

  beginBuild(name: string) {
    this.db
      .query(
        `insert into repos (name, state) values (?, 'building')
         on conflict (name) do update set state = 'building', note = null, output = null`,
      )
      .run(name);
  }

  saveVisibility(name: string, isPrivate: boolean) {
    this.db.query("update repos set private = ? where name = ?").run(isPrivate, name);
  }

  finishBuild(name: string, { install, test, checkpoint, commit, agent }: Built) {
    this.db
      .query(
        `update repos set state = 'built', install = $install, test = $test, checkpoint = $checkpoint,
           "commit" = $commit, agent = $agent, builtAt = $at
         where name = $name`,
      )
      .run({ name, install, test, checkpoint, commit, agent, at: new Date().toISOString() });
  }

  failBuild(name: string, note: string, output: string) {
    this.db.query("update repos set state = 'failed', note = ?, output = ? where name = ?").run(note, output, name);
  }

  /** Files whatever was still going when the Perch last stopped, a drill included: nothing is watching it any more. */
  closeInterrupted() {
    this.stopSetup("The Perch restarted during setup.");
    this.db.query("update nights set state = 'incomplete', note = ? where state = 'running'").run("The Perch restarted during this night.");
    this.db.query("update repos set state = 'failed', note = ? where state = 'building'").run("The Perch restarted during this build.");
    this.db.query("update proofs set state = 'failed', note = ? where state = 'proving'").run("The Perch restarted during this proof.");
    for (const runs of ["runs", "drillRuns"])
      this.db
        .query(`update ${runs} set outcome = 'failed', cause = 'ours', note = ? where outcome is null`)
        .run("The Perch restarted during this run.");
    for (const { id, state } of this.drills())
      if (state === "running") this.endDrill(id, { state: "failed", note: "The Perch restarted during this drill." });
  }

  close() {
    this.db.close();
  }

  private saveDefinition(table: "tasks" | "arms", thing: { id: string }) {
    this.db
      .query(`insert into ${table} values (?, ?) on conflict (id) do update set definition = excluded.definition`)
      .run(thing.id, JSON.stringify(thing));
  }

  private definitions<T>(table: "tasks" | "arms"): T[] {
    const rows = this.db.query(`select definition from ${table} order by rowid`).all() as { definition: string }[];
    return rows.map((row) => JSON.parse(row.definition));
  }
}
