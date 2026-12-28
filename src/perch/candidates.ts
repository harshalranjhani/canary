import { eachOf } from "./each-of.ts";
import type { ChangedFile, DetailedCommit, GitHub, ListedCommit, Thread } from "./github.ts";
import { saysWhatWasWanted, tellingWords } from "./wording.ts";

/** A commit that would make a good Task, with one line on why. */
export type Candidate = { sha: string; title: string; date: string; reason: string };

/** Why a commit was left out. */
export type LeftOut = "nothing before it" | "not code and tests" | "too big" | "nothing asked";

export type Search = {
  /** How many commits were read. */
  read: number;
  /** The candidates worth taking without reading them all, best first. */
  best: Candidate[];
  others: Candidate[];
  leftOut: Record<LeftOut, number>;
};

/** How far back to look. Each commit costs one request to GitHub. */
const COMMITS = 300;
/** A Task has to be small: under this many changed lines outside tests, and at most this many files. */
const LINES = 200;
const FILES = 8;
const BEST = 10;
const FULL_REQUEST = 8; // telling words, which is more than a title usually has
const MENTIONS = 3; // of the issues a vague message links to, how many to read

/** Finds the commits of a repository that would make good Tasks. */
export async function findCandidates(github: GitHub): Promise<Search> {
  const listed = await github.commits(COMMITS);
  const commits = await eachOf(listed, ({ sha }) => github.commit(sha));
  const judgements = await eachOf(commits, (commit) => consider(commit, github));
  const good = new Map(commits.filter((_, i) => typeof judgements[i] !== "string").map((commit) => [commit.sha, commit]));
  const candidates: Judged[] = [];
  const leftOut = { "nothing before it": 0, "not code and tests": 0, "too big": 0, "nothing asked": 0 };
  for (const judged of judgements) {
    if (typeof judged === "string") leftOut[judged]++;
    else if (!repeats(good.get(judged.sha)!, good)) candidates.push(judged);
  }
  // Sorting keeps the newest first among equals.
  candidates.sort((a, b) => b.merit - a.merit);
  return { read: commits.length, best: candidates.slice(0, BEST), others: candidates.slice(BEST), leftOut };
}

type Judged = Candidate & { merit: number };

async function consider({ sha, commit, parents, files = [] }: DetailedCommit, github: GitHub): Promise<Judged | LeftOut> {
  const tests = files.filter(isTest);
  const others = files.filter((file) => !isTest(file));
  const changed = linesOf(others);
  // With no commit before it there is nothing for a Task to start from.
  if (!parents.length) return "nothing before it";
  // Moved files count for nothing, and deleted tests or notes about them leave nothing to check a Task with.
  const checks = tests.filter((file) => file.status !== "removed" && !PROSE.test(file.filename));
  if (!linesOf(checks) || !changed) return "not code and tests";
  if (changed >= LINES || files.length > FILES) return "too big";
  const source = saysWhatWasWanted(commit.message)
    ? "The message says what was wanted."
    : await linkedSource({ sha, commit, parents }, github);
  if (!source) return "nothing asked";
  return {
    merit: merit(commit.message, others, tests, changed),
    sha,
    title: commit.message.split("\n")[0]!,
    date: commit.committer.date,
    reason: `Changes ${count(changed, "line")} in ${count(others.length, "file")}, with ${count(tests.length, "test file")}. ${source}`,
  };
}

/** What makes one candidate better than another: code to change, tests that ask for something new, a full request, a small change. */
function merit(message: string, others: ChangedFile[], tests: ChangedFile[], changed: number) {
  let points = 0;
  if (others.some(({ filename }) => !NOT_CODE.test(filename))) points += 4;
  if (tests.some(({ additions }) => additions > 0)) points += 2;
  if (tellingWords(message) >= FULL_REQUEST) points += 2;
  if (changed <= LINES / 4) points += 1;
  return points;
}

/** Looks for an issue or pull request that says what a vague message doesn't. */
async function linkedSource(commit: ListedCommit, github: GitHub) {
  for await (const thread of linkedThreads(commit, github))
    if (saysWhatWasWanted(`${thread.title}\n${thread.body ?? ""}`)) return `${nameThread(thread)} says what was wanted: “${thread.title}”`;
  return null;
}

export function nameThread({ number, pull_request }: Thread) {
  return `${pull_request ? "Pull request" : "Issue"} #${number}`;
}

/** The issues and pull requests a commit's message mentions, then the pull requests it came from, each followed by the issues it closes. */
export async function* linkedThreads({ sha, commit, parents }: ListedCommit, github: GitHub): AsyncGenerator<Thread> {
  for (const number of mentions(commit.message, github.repository)) {
    const thread = await github.thread(number);
    if (thread) yield* withClosed(thread, github);
  }
  // A merge that names no pull request only brought a branch up to date: the pull request it sits in asked for something else.
  if (parents.length > 1) return;
  for (const pull of await github.pullsOf(sha)) yield* withClosed({ ...pull, pull_request: {} }, github);
}

const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(\S+)/gi;

async function* withClosed(thread: Thread, github: GitHub): AsyncGenerator<Thread> {
  yield thread;
  if (!thread.pull_request) return;
  const closes = [...(thread.body ?? "").matchAll(CLOSES)].map(([, named]) => named).join(" ");
  for (const number of mentions(closes, github.repository)) {
    const closed = await github.thread(number);
    if (closed) yield closed;
  }
}

/** The numbers of this repository's issues and pull requests a message mentions: "#12", "owner/name#12" or a full address. */
function mentions(message: string, repository: string) {
  const short = [...message.matchAll(/(?<![\w/&#.-])#(\d+)\b/g)].map(([, number]) => number);
  const full = [...message.matchAll(/(?<![\w.-])([\w-]+\/[\w.-]+)(?:\/issues\/|\/pull\/|#)(\d+)/gi)]
    .filter(([, named]) => named!.toLowerCase() === repository.toLowerCase())
    .map(([, , number]) => number);
  return [...new Set([...short, ...full].map(Number))].slice(0, MENTIONS);
}

/** Whether a merge brought in a single commit that is itself a candidate, and so is the same change twice. */
function repeats({ parents, files }: DetailedCommit, good: Map<string, DetailedCommit>) {
  const brought = parents[1] && good.get(parents[1].sha);
  const shape = (changed: ChangedFile[] = []) => changed.map((f) => `${f.filename} ${f.additions} ${f.deletions}`).sort().join("\n");
  return Boolean(brought) && shape(files) === shape(brought!.files);
}

const TEST_FOLDER = /(^|\/)(tests?|__tests__|e2e|testing|testdata|__snapshots__|__mocks__|androidTest)\//;
const SPEC_FOLDER = /(^|\/)specs?\//;
const TEST_NAME =
  /([._-](test|spec|cy|unittest)\.\w+|(^|\/)tests?\.\w+|(^|\/)(test_[^/]*|conftest)\.py|(^|\/)t\/.*\.t|[a-z\d](Tests?|Spec)\.(java|kt|scala|groovy|php|cs|swift))$/;
const PROSE = /\.(md|mdx|rst|adoc)$/i;
const NOT_CODE = /\.(md|mdx|rst|adoc|txt|json|ya?ml|toml|lock|svg|png)$/i;

/** By its path, as test runners do. A folder called "spec" often holds documents, so only code there counts. */
export function isTest({ filename }: Pick<ChangedFile, "filename">) {
  return TEST_NAME.test(filename) || TEST_FOLDER.test(filename) || (SPEC_FOLDER.test(filename) && !NOT_CODE.test(filename));
}

function linesOf(files: ChangedFile[]) {
  return files.reduce((sum, file) => sum + file.additions + file.deletions, 0);
}

function count(n: number, thing: string) {
  return `${n} ${thing}${n === 1 ? "" : "s"}`;
}
