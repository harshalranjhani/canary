import type { Changed, Detailed, GitHub, Thread } from "./github.ts";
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
const AT_ONCE = 16; // the connector allows 32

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

async function consider({ sha, commit, parents, files = [] }: Detailed, github: GitHub): Promise<Judged | LeftOut> {
  const tests = files.filter(isTest);
  const others = files.filter((file) => !isTest(file));
  // With no commit before it there is nothing for a Task to start from.
  if (!parents.length) return "nothing before it";
  // Deleted tests leave nothing to check a Task with.
  if (tests.every((file) => file.status === "removed") || !others.length) return "not code and tests";
  const changed = others.reduce((sum, file) => sum + file.additions + file.deletions, 0);
  if (changed >= LINES || files.length > FILES) return "too big";
  const source = saysWhatWasWanted(commit.message)
    ? "The message says what was wanted."
    : await linkedSource(sha, commit.message, parents.length > 1, github);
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
function merit(message: string, others: Changed[], tests: Changed[], changed: number) {
  let points = 0;
  if (others.some(({ filename }) => !NOT_CODE.test(filename))) points += 4;
  if (tests.some(({ additions }) => additions > 0)) points += 2;
  if (tellingWords(message) >= FULL_REQUEST) points += 2;
  if (changed <= LINES / 4) points += 1;
  return points;
}

/** Looks for an issue or pull request that says what a vague message doesn't. */
async function linkedSource(sha: string, message: string, isMerge: boolean, github: GitHub) {
  const says = (thread: Thread | null) => thread && saysWhatWasWanted(`${thread.title}\n${thread.body ?? ""}`);
  const describe = ({ number, title, pull_request }: Thread, isPull = Boolean(pull_request)) =>
    `${isPull ? "Pull request" : "Issue"} #${number} says what was wanted: “${title}”`;

  for (const number of mentions(message, github.repository)) {
    const thread = await github.thread(number);
    if (thread && says(thread)) return describe(thread);
  }
  // A merge that names no pull request only brought a branch up to date: the pull request it sits in asked for something else.
  if (isMerge) return null;
  const pull = (await github.pullsOf(sha)).find(says);
  return pull ? describe(pull, true) : null;
}

/** The numbers of this repository's issues and pull requests a message mentions: "#12", or a full address. */
function mentions(message: string, repository: string) {
  const short = [...message.matchAll(/(?<![\w/&#])#(\d+)\b/g)].map(([, number]) => number);
  const full = [...message.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d+)/gi)]
    .filter(([, named]) => named!.toLowerCase() === repository.toLowerCase())
    .map(([, , number]) => number);
  return [...new Set([...short, ...full].map(Number))].slice(0, MENTIONS);
}

/** Whether a merge brought in a single commit that is itself a candidate, and so is the same change twice. */
function repeats({ parents, files }: Detailed, good: Map<string, Detailed>) {
  const brought = parents[1] && good.get(parents[1].sha);
  const shape = (changed: Changed[] = []) => changed.map((f) => `${f.filename} ${f.additions} ${f.deletions}`).sort().join("\n");
  return Boolean(brought) && shape(files) === shape(brought!.files);
}

const TEST_FOLDER = /(^|\/)(tests?|__tests__|specs?|e2e|testing|testdata|__snapshots__|__mocks__|androidTest)\//;
const TEST_NAME = /([._-](test|spec)\.\w+|(^|\/)(test_[^/]*|conftest)\.py|[a-z\d](Tests?|Spec)\.(java|kt|scala|groovy|php|cs|swift))$/;
const NOT_CODE = /\.(md|mdx|rst|adoc|txt|json|ya?ml|toml|lock|svg|png)$/i;
const PROSE = /\.(md|mdx|rst|adoc)$/i;

/** By its path, as test runners do. Prose in a folder called "spec" is not a test. */
function isTest({ filename }: Changed) {
  return TEST_NAME.test(filename) || (TEST_FOLDER.test(filename) && !PROSE.test(filename));
}

function count(n: number, thing: string) {
  return `${n} ${thing}${n === 1 ? "" : "s"}`;
}

/** Does the same to every item, a few at a time, and answers in their order. */
async function eachOf<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const queue = items.entries();
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (const [i, item] of queue) results[i] = await work(item);
    }),
  );
  return results;
}
