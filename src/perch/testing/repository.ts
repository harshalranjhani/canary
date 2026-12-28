import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const SUBMODULE = "1".repeat(40);

export type Commit = {
  message: string;
  /** What each file holds after the commit; null deletes it, and SUBMODULE puts another repository there. */
  files: Record<string, string | null>;
  /** Commits made on a branch and brought in by this one, which is then a merge. */
  branch?: Commit[];
  /** The pull request GitHub knows this commit came from. */
  pull?: number;
};

export type Repository = {
  name: string;
  isPrivate?: boolean;
  /** The Owner's other repositories, by name. They were pushed to longer ago. */
  others?: string[];
  /** Oldest first. */
  commits: Commit[];
  /** Issues and pull requests, by number. */
  issues?: Record<number, { title: string; body: string | null; pull?: boolean }>;
  /** GitHub refuses every request about it, with this. */
  refuses?: { status: number; message: string };
};

type Detail = {
  sha: string;
  commit: { message: string; committer: { date: string }; tree: { sha: string } };
  parents: { sha: string }[];
  files: { filename: string; status: string; additions: number; deletions: number }[];
};

/** GitHub's API for one repository: a real git repository is made from the commits, and git says what each changed. */
export function fakeGitHub(repository: Repository) {
  const { dir, details, pulls } = build(repository.commits);
  const git = (...args: string[]) => Bun.spawnSync(["git", "-C", dir, ...args]).stdout;
  const { name, issues = {}, others = [] } = repository;
  // A test can change it while the Perch runs.
  const isPrivate = () => repository.isPrivate ?? false;
  const issue = (n: number) => {
    const { pull, ...text } = issues[n]!;
    return { number: n, ...text, ...(pull && { pull_request: {} }) };
  };

  const remove = () => rmSync(dir, { recursive: true });
  const answer = (path: string, query: URLSearchParams): Response => {
    if (path === "/user/repos") {
      const all = [name, ...others].map((full_name) => ({ full_name, private: full_name === name && isPrivate() }));
      return Response.json(paged(all, query));
    }
    const { refuses } = repository;
    const refusal = refuses && Response.json({ message: refuses.message }, { status: refuses.status, headers: { location: "https://api.github.test/" } });
    if (path === `/repos/${name}`) return refusal ?? Response.json({ private: isPrivate(), default_branch: "main" });
    // GitHub sends whoever wants a tarball on to another host.
    if (path === "/codeload")
      return new Response(new Uint8Array(git("archive", "--format=tar.gz", "--prefix=owner-repository/", query.get("commit")!)));
    const [, asked, rest] = path.match(/^\/repos\/([^/]+\/[^/]+)\/(.+)$/) ?? [];
    const missing = Response.json({ message: "Not Found" }, { status: 404 });
    if (asked !== name || !rest) return missing;
    if (refusal) return refusal;
    if (rest === "commits") {
      if (!details.length) return Response.json({ message: "Git Repository is empty." }, { status: 409 });
      return Response.json(paged(details, query).map(({ files, ...listed }) => listed));
    }
    const [kind, id, more] = rest.split("/");
    if (kind === "tarball" && details.some(({ sha }) => sha === id))
      return new Response(null, { status: 302, headers: { location: `/github/codeload?commit=${id}` } });
    if (kind === "git" && id === "trees") {
      const entries = [...git("ls-tree", "-r", more!).toString().matchAll(/^(\d+) (\w+) (\w+)\t(.+)$/gm)];
      return Response.json({ truncated: false, tree: entries.map(([, mode, type, sha, path]) => ({ mode, type, sha, path })) });
    }
    if (kind === "git" && id === "blobs") return Response.json({ encoding: "base64", content: git("cat-file", "blob", more!).toString("base64") });
    if (kind === "issues" && issues[Number(id)]) return Response.json(issue(Number(id)));
    const detail = id === "main" ? details[0] : details.find((d) => d.sha === id);
    if (kind !== "commits" || !detail) return missing;
    if (more === "pulls") return Response.json(pulls.has(detail.sha) ? [issue(pulls.get(detail.sha)!)] : []);
    return Response.json(detail);
  };
  return { answer, remove };
}

function paged<T>(all: T[], query: URLSearchParams) {
  const size = Number(query.get("per_page") ?? 30);
  const from = (Number(query.get("page") ?? 1) - 1) * size;
  return all.slice(from, from + size);
}

function build(commits: Commit[]) {
  const dir = mkdtempSync(join(tmpdir(), "canary-repository-"));
  const git = (args: string[], input = "") => {
    const { exitCode, stdout, stderr } = Bun.spawnSync(["git", "-C", dir, ...args], { stdin: Buffer.from(input) });
    if (exitCode !== 0) throw new Error(`git ${args[0]}: ${stderr}`);
    return stdout.toString();
  };
  try {
    const pulls = new Map<string, number>();
    const pullByMark = new Map<number, number>();
    const data = (text: string) => `data ${Buffer.byteLength(text)}\n${text}\n`;
    let script = "";
    let mark = 0;
    const write = (commit: Commit, parent: number, on: string): number => {
      const merged = commit.branch?.reduce((tip, made) => write(made, tip, "side"), parent);
      mark++;
      script += `commit refs/heads/${on}\nmark :${mark}\ncommitter Owner <owner@example.com> ${1798000000 + mark * 3600} +0000\n`;
      script += data(commit.message);
      if (parent) script += `from :${parent}\n`;
      if (merged) script += `merge :${merged}\n`;
      // A merge starts from its first parent, so it is told what the branch changed.
      const files = Object.assign({}, ...(commit.branch ?? []).map((made) => made.files), commit.files);
      for (const [path, text] of Object.entries<string | null>(files))
        if (text === SUBMODULE) script += `M 160000 ${SUBMODULE} ${path}\n`;
        else script += text === null ? `D ${path}\n` : `M 100644 inline ${path}\n${data(text)}`;
      if (commit.pull) pullByMark.set(mark, commit.pull);
      return mark;
    };
    commits.reduce((tip, commit) => write(commit, tip, "main"), 0);
    git(["init", "--quiet", "--bare"]);
    if (!commits.length) return { dir, details: [], pulls };
    git(["fast-import", "--quiet", "--force", `--export-marks=${join(dir, "marks")}`], script);
    for (const [, made, sha] of readFileSync(join(dir, "marks"), "utf8").matchAll(/^:(\d+) (\w+)$/gm))
      if (pullByMark.has(Number(made))) pulls.set(sha!, pullByMark.get(Number(made))!);
    const log = ["log", "main", "--diff-merges=first-parent", "--raw", "--numstat", "--no-renames"];
    return { dir, details: git([...log, "--format=%x1e%H%x1f%T%x1f%P%x1f%cI%x1f%B%x1f"]).split("\x1e").slice(1).map(readCommit), pulls };
  } catch (error) {
    rmSync(dir, { recursive: true });
    throw error;
  }
}

const STATUS: Record<string, string> = { A: "added", M: "modified", D: "removed" };

function readCommit(entry: string): Detail {
  const [sha, tree, parents, date, message, changes] = entry.split("\x1f") as [string, string, string, string, string, string];
  const status = new Map([...changes.matchAll(/^:.* ([AMD])\t(.+)$/gm)].map(([, letter, path]) => [path, STATUS[letter!]!]));
  return {
    sha,
    commit: { message: message.trimEnd(), committer: { date }, tree: { sha: tree } },
    parents: parents.split(" ").filter(Boolean).map((parent) => ({ sha: parent })),
    files: [...changes.matchAll(/^(\d+)\t(\d+)\t(.+)$/gm)].map(([, additions, deletions, filename]) => ({
      filename: filename!,
      status: status.get(filename!)!,
      additions: Number(additions),
      deletions: Number(deletions),
    })),
  };
}
