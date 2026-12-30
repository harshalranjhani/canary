import { join } from "node:path";
import { isTest } from "./candidates.ts";
import type { Files, Task, WrittenTask } from "./tasks.ts";

/** What the Cage is given for a Task, and the commands that check it. */
export type Kit = {
  /** The start state, for place.sh. */
  start: Files;
  /** The test files that go over whatever is there, for check.sh. `added` are the files the agent made. */
  tests(added: string[]): Files;
  targetCheck: string;
  /** For the tests that passed before. Null when there are none, or the target check runs them too. */
  beforeCheck: string | null;
};

/** The files of a Task made from a commit, packed as base64 of a gzipped tarball. */
export type Pack = {
  start: string;
  /** Every test file at the commit, not only those it changed: the agent may have changed or deleted the others. */
  tests: string;
  /** Every test file at the commit or its parent. They go before the commit's are put in, so that one it deleted stays deleted. */
  testFiles: string[];
};

/** For each test command. Code that hangs its tests has failed them. */
export const TESTS_SECONDS = 5 * 60;

export async function cageScript(...names: ("place" | "agent" | "check" | "build")[]) {
  const parts = names.some((name) => name === "check" || name === "build") ? ["postgres", ...names] : names;
  const scripts = parts.map((name) => Bun.file(join(import.meta.dir, `../cage/${name}.sh`)).text());
  return (await Promise.all(scripts)).join("\n");
}

/** A Task made from a commit is checked with every test, which is what its repository's test command was proven for. */
export function packedKit(testCommand: string, { start, tests, testFiles }: Pack): Kit {
  return {
    start: { "start.b64": start },
    // A test the agent wrote for itself decides nothing, and could clash with the commit's.
    tests: (added) => ({
      "tests.b64": tests,
      "test-files": [...testFiles, ...added.filter((filename) => isTest({ filename }))].map((path) => `${path}\0`).join(""),
    }),
    targetCheck: testCommand,
    beforeCheck: null,
  };
}

/** A hand-written Task names its tests. */
export function writtenKit(task: WrittenTask): Kit {
  return {
    start: under("start", task.start),
    tests: () => under("work", { ...olderTests(task), ...task.tests }),
    targetCheck: naming(task, task.targetTests),
    beforeCheck: task.passedBefore.length ? naming(task, task.passedBefore) : null,
  };
}

/** The files of the tests that passed before, as they were: the agent may have changed or deleted them. */
function olderTests({ start, passedBefore }: WrittenTask): Files {
  // A test can be named within its file, as in "tests/test_api.py::test_get".
  const files = passedBefore.map((name) => name.replace(/^\.\//, "").split("::")[0]!);
  return Object.fromEntries(Object.entries(start).filter(([path]) => files.includes(path)));
}

function naming({ testCommand }: Task, tests: string[]) {
  return [testCommand, ...tests.map((name) => `'${name.replaceAll("'", `'\\''`)}'`)].join(" ");
}

function under(folder: string, files: Files): Files {
  return Object.fromEntries(Object.entries(files).map(([path, text]) => [`${folder}/${path}`, text]));
}
