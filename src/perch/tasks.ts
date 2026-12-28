import { join } from "node:path";

/** Paths, relative to the repository, and what they hold. */
export type Files = Record<string, string>;

type AnyTask = {
  id: string;
  title: string;
  request: string;
  /** Its exit is what decides the Run. */
  testCommand: string;
};

/** A Task made from a commit of the Owner's. Its files are kept apart, since they can be many (see kit.ts). */
export type CommitTask = AnyTask & {
  repository: string;
  commit: string;
  /** The commit it starts from. */
  parent: string;
  /** The request before it was tidied. */
  original: string;
  /** The Cage it was proven in, and so the one its Runs start from. */
  checkpoint: string;
};

/** A Task somebody wrote by hand, in tasks/. */
export type WrittenTask = AnyTask & {
  /** The repository as the agent finds it. */
  start: Files;
  /** The commit's own tests, which the Cage sees only once the agent has stopped. */
  tests: Files;
  /** Names of tests, which go after the test command. */
  targetTests: string[];
  passedBefore: string[];
};

export type Task = CommitTask | WrittenTask;

/** All there is to show Visitors of a Task from a private repository. Its title is only a number. */
export type WithheldTask = Pick<AnyTask, "id" | "title"> & { withheld: true };
export type ShownTask = Task | WithheldTask;

/** Reads the hand-written Tasks: one folder each, with task.json, start/ and tests/. */
export async function readTasks(folder: string): Promise<WrittenTask[]> {
  const tasks: WrittenTask[] = [];
  for (const path of [...new Bun.Glob("*/task.json").scanSync(folder)].sort()) {
    const id = path.split("/")[0]!;
    const written = await Bun.file(join(folder, path)).json();
    tasks.push({
      ...written,
      id,
      start: await readFiles(join(folder, id, "start")),
      tests: await readFiles(join(folder, id, "tests")),
    });
  }
  return tasks;
}

async function readFiles(folder: string): Promise<Files> {
  const files: Files = {};
  for (const path of new Bun.Glob("**/*").scanSync({ cwd: folder, dot: true }))
    files[path] = await Bun.file(join(folder, path)).text();
  return files;
}
