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
  /** Oldest first. */
  commits: Commit[];
  /** Issues and pull requests, by number. */
  issues?: Record<number, { title: string; body: string | null; pull?: boolean }>;
  /** GitHub refuses every request about it, with this. */
  refuses?: { status: number; message: string };
};

type Detail = {
  sha: string;
  commit: { message: string; committer: { date: string } };
  parents: { sha: string }[];
  files: { filename: string; status: string; additions: number; deletions: number }[];
};

/** GitHub's API for one repository: a real git repository is made from the commits, and git says what each changed. */
export function fakeGitHub(repository: Repository) {
  const { details, pulls, head } = build(repository.commits);
  const { name, issues = {}, isPrivate = false, refuses } = repository;
  const issue = (n: number) => {
    const { pull, ...text } = issues[n]!;
    return { number: n, ...text, ...(pull && { pull_request: {} }) };
  };

  return (path: string, query: URLSearchParams): Response => {
    if (path === `/repos/${name}`) return Response.json({ private: isPrivate, default_branch: "main" });
    // GitHub sends whoever wants a tarball on to another host.
    if (path === "/codeload") return new Response(new Uint8Array(head!.tarball));
    const [, asked, rest] = path.match(/^\/repos\/([^/]+\/[^/]+)\/(.+)$/) ?? [];
    const missing = Response.json({ message: "Not Found" }, { status: 404 });
    if (asked !== name || !rest) return missing;
    if (refuses) return Response.json({ message: refuses.message }, { status: refuses.status, headers: { location: "https://api.github.test/" } });
    if (rest === "commits") {
      if (!details.length) return Response.json({ message: "Git Repository is empty." }, { status: 409 });
      const size = Number(query.get("per_page") ?? 30);
      const from = (Number(query.get("page") ?? 1) - 1) * size;
      return Response.json(details.slice(from, from + size).map(({ files, ...listed }) => listed));
    }
    if (head && rest === `tarball/${details[0]!.sha}`)
      return new Response(null, { status: 302, headers: { location: `/github/codeload` } });
    if (head && rest === `git/trees/${head.tree}`)
      return Response.json({ truncated: false, tree: head.entries.map(({ content, ...entry }) => entry) });
    const blob = head?.entries.find(({ sha }) => rest === `git/blobs/${sha}`);
    if (blob) return Response.json({ encoding: "base64", content: blob.content });
    if (rest === "commits/main") return Response.json({ ...details[0], commit: { ...details[0]!.commit, tree: { sha: head!.tree } } });
    const [kind, id, more] = rest.split("/");
    if (kind === "issues" && issues[Number(id)]) return Response.json(issue(Number(id)));
    const detail = details.find((d) => d.sha === id);
    if (kind !== "commits" || !detail) return missing;
    if (more === "pulls") return Response.json(pulls.has(detail.sha) ? [issue(pulls.get(detail.sha)!)] : []);
    return Response.json(detail);
  };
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
    if (!commits.length) return { details: [], pulls, head: null };
    git(["fast-import", "--quiet", "--force", `--export-marks=${join(dir, "marks")}`], script);
    for (const [, made, sha] of readFileSync(join(dir, "marks"), "utf8").matchAll(/^:(\d+) (\w+)$/gm))
      if (pullByMark.has(Number(made))) pulls.set(sha!, pullByMark.get(Number(made))!);
    const log = ["log", "main", "--diff-merges=first-parent", "--raw", "--numstat", "--no-renames"];
    const entries = [...git(["ls-tree", "-r", "main"]).matchAll(/^(\d+) (\w+) (\w+)\t(.+)$/gm)].map(([, mode, type, sha, path]) => ({
      ...{ mode: mode!, type: type!, sha: sha!, path: path! },
      content: type === "blob" ? Buffer.from(git(["cat-file", "blob", sha!])).toString("base64") : "",
    }));
    const tarball = Bun.spawnSync(["git", "-C", dir, "archive", "--format=tar.gz", "--prefix=owner-repository/", "main"]).stdout;
    const head = { tree: git(["rev-parse", "main^{tree}"]).trim(), entries, tarball };
    return { head, details: git([...log, "--format=%x1e%H%x1f%P%x1f%cI%x1f%B%x1f"]).split("\x1e").slice(1).map(readCommit), pulls };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

const STATUS: Record<string, string> = { A: "added", M: "modified", D: "removed" };

function readCommit(entry: string): Detail {
  const [sha, parents, date, message, changes] = entry.split("\x1f") as [string, string, string, string, string];
  const status = new Map([...changes.matchAll(/^:.* ([AMD])\t(.+)$/gm)].map(([, letter, path]) => [path, STATUS[letter!]!]));
  return {
    sha,
    commit: { message: message.trimEnd(), committer: { date } },
    parents: parents.split(" ").filter(Boolean).map((parent) => ({ sha: parent })),
    files: [...changes.matchAll(/^(\d+)\t(\d+)\t(.+)$/gm)].map(([, additions, deletions, filename]) => ({
      filename: filename!,
      status: status.get(filename!)!,
      additions: Number(additions),
      deletions: Number(deletions),
    })),
  };
}
