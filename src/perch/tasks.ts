import { join } from "node:path";

/** Paths, relative to the repository, and what they hold. */
export type Files = Record<string, string>;

export type Task = {
  id: string;
  title: string;
  /** The Owner's repository it came from, whose Cage it runs in. Hand-written Tasks have none. */
  repository?: string;
  request: string;
  /** The repository as the agent finds it. */
  start: Files;
  /** The commit's own tests, which the Cage sees only once the agent has stopped. */
  tests: Files;
  /** Run with the names of tests after it; its exit is what decides the Run. */
  testCommand: string;
  targetTests: string[];
  passedBefore: string[];
};

/** Reads the hand-written Tasks: one folder each, with task.json, start/ and tests/. */
export async function readTasks(folder: string): Promise<Task[]> {
  const tasks: Task[] = [];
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
