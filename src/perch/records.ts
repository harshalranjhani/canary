import { Database } from "bun:sqlite";
import type { Arm } from "./arms.ts";
import type { Finished } from "./runner.ts";
import type { Task } from "./tasks.ts";

export type Run = {
  id: number;
  task: string;
  arm: string;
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

export type Artifacts = { transcript: string; diff: string; testOutput: string };

const SCHEMA = `
  create table if not exists tasks (id text primary key, definition text not null);
  create table if not exists arms (id text primary key, definition text not null);
  create table if not exists runs (
    id integer primary key autoincrement,
    task text not null references tasks (id),
    arm text not null references arms (id),
    startedAt text not null,
    outcome text, cause text, note text,
    turns integer, tokensIn integer, tokensCached integer, tokensOut integer,
    seconds real, cost real, model text, upstream text
  );
  create table if not exists artifacts (
    run integer primary key references runs (id),
    transcript text not null, diff text not null, testOutput text not null
  );
`;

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

  tasks() {
    return this.definitions<Task>("tasks");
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

  begin(task: string, arm: string) {
    const { lastInsertRowid } = this.db
      .query("insert into runs (task, arm, startedAt) values (?, ?, ?)")
      .run(task, arm, new Date().toISOString());
    return Number(lastInsertRowid);
  }

  finish(id: number, { outcome, cause, note, numbers, seconds, transcript, diff, testOutput }: Finished) {
    const { models, upstreams, ...counts } = numbers;
    this.db.transaction(() => {
      this.db
        .query(
          `update runs set outcome = $outcome, cause = $cause, note = $note, turns = $turns, tokensIn = $tokensIn, tokensCached = $tokensCached,
             tokensOut = $tokensOut, seconds = $seconds, cost = $cost, model = $model, upstream = $upstream
           where id = $id`,
        )
        .run({ id, outcome, cause, note, seconds, ...counts, model: models.join(", "), upstream: upstreams.join(", ") });
      this.db
        .query("insert into artifacts (run, transcript, diff, testOutput) values (?, ?, ?, ?)")
        .run(id, transcript, diff, testOutput);
    })();
  }

  /** Files a Run that was still going when the Perch last stopped: nothing is watching it any more. */
  closeInterrupted() {
    this.db
      .query("update runs set outcome = 'failed', cause = 'ours', note = ? where outcome is null")
      .run("The Perch restarted during this run.");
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
