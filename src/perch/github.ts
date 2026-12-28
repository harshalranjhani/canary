import type { ConnectorState } from "./connectors.ts";

/** What GitHub says of a commit, as far as Canary reads it. */
export type ListedCommit = {
  sha: string;
  commit: { message: string; committer: { date: string }; tree: { sha: string } };
  parents: { sha: string }[];
};
export type ChangedFile = { filename: string; status: string; additions: number; deletions: number };
export type DetailedCommit = ListedCommit & { files?: ChangedFile[] };
/** An issue or a pull request. */
export type Thread = { number: number; title: string; body: string | null; pull_request?: object };

/** One thing in a repository's tree. A submodule has the type "commit". */
export type Entry = { path: string; mode: string; type: string; sha: string };

/** GitHub couldn't or wouldn't answer, in words for the Owner. */
export class GitHubError extends Error {
  constructor(
    message: string,
    /** As HTTP has it: 404 when there is no such repository, 502 when GitHub is the trouble. */
    readonly status = 502,
  ) {
    super(message);
  }
}

/** Whether a text is written as GitHub names repositories: "owner/name". */
export function isRepositoryName(text: string) {
  return /^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(text);
}

export type ListedRepository = { full_name: string; private: boolean };

const PAGE = 100; // the most GitHub lists at once
const ANSWER_MS = 20_000;
const TARBALL_MS = 5 * 60_000;

type Connector = Extract<ConnectorState, { baseUrl: string }>;

/** The Owner's own repositories, those pushed to last first. */
export async function ownRepositories(connector: Connector): Promise<ListedRepository[]> {
  const repositories: ListedRepository[] = [];
  for (let page = 1; ; page++) {
    const response = await request(connector, `user/repos?affiliation=owner&sort=pushed&per_page=${PAGE}&page=${page}`);
    if (!response.ok) return refused(response);
    const listed = (await response.json().catch(unreachable)) as ListedRepository[];
    repositories.push(...listed);
    if (listed.length < PAGE) return repositories;
  }
}

/** One repository, read through the GitHub connector. Canary only ever reads. */
export class GitHub {
  constructor(
    private connector: Connector,
    readonly repository: string,
  ) {}

  /** Whether the repository is private, and its main branch. */
  async about() {
    return (await this.ask<{ private: boolean; default_branch: string } | null>("", { 404: null })) ?? this.unseen();
  }

  /** The newest commits, newest first. */
  async commits(most: number): Promise<ListedCommit[]> {
    const commits: ListedCommit[] = [];
    while (commits.length < most) {
      const page = await this.ask<ListedCommit[] | null>(`commits?per_page=${PAGE}&page=${commits.length / PAGE + 1}`, { 404: null, 409: [] });
      if (!page) return this.unseen();
      commits.push(...page);
      if (page.length < PAGE) break;
    }
    return commits.slice(0, most);
  }

  /** A commit with the files it changed; a merge is compared with its first parent. */
  commit(sha: string) {
    return this.ask<DetailedCommit>(`commits/${sha}`);
  }

  /** The issue or pull request with a number, or null when there is none. */
  thread(number: number) {
    return this.ask<Thread | null>(`issues/${number}`, { 404: null, 410: null });
  }

  /** The pull requests a commit came from. */
  pullsOf(sha: string) {
    return this.ask<Thread[]>(`commits/${sha}/pulls`);
  }

  /** Everything in a tree, however deep. */
  tree(sha: string) {
    return this.ask<{ tree: Entry[]; truncated: boolean }>(`git/trees/${sha}?recursive=1`);
  }

  async blob(sha: string) {
    return Buffer.from((await this.ask<{ content: string }>(`git/blobs/${sha}`)).content, "base64");
  }

  /** The files at a commit, as GitHub packs them. */
  async tarball(sha: string) {
    const answer = await this.request(`tarball/${sha}`);
    const elsewhere = answer.headers.get("location");
    if (!elsewhere) return refused(answer);
    // The connector doesn't follow GitHub to its other host. That address lets anyone in for a while, so no error may quote it.
    const response = await fetch(new URL(elsewhere, answer.url), { signal: AbortSignal.timeout(TARBALL_MS) }).catch(unreachable);
    if (!response.ok) throw new GitHubError(`GitHub answered ${response.status} for the repository's files.`);
    return Buffer.from(await response.arrayBuffer().catch(unreachable));
  }

  /** `instead` holds what to answer for a status that isn't an error here. */
  private async ask<T>(path: string, instead: Record<number, T> = {}): Promise<T> {
    const response = await this.request(path);
    if (response.ok) return (await response.json().catch(unreachable)) as T;
    if (response.status in instead) return instead[response.status] as T;
    if (response.status >= 300 && response.status < 400)
      throw new GitHubError(`${this.repository} has been renamed on GitHub. Ask for it by its new name.`, 404);
    return refused(response);
  }

  private request(path: string) {
    return request(this.connector, `repos/${this.repository}${path && `/${path}`}`);
  }

  private unseen(): never {
    throw new GitHubError(`GitHub has no repository called ${this.repository}, or this Canary can't see it.`, 404);
  }
}

function request(connector: Connector, path: string) {
  return fetch(`${connector.baseUrl}/${path}`, {
    headers: { accept: "application/vnd.github+json" },
    // Following it would leave the connector, and with it the Owner's sign-in.
    redirect: "manual",
    signal: AbortSignal.timeout(ANSWER_MS),
  }).catch(unreachable);
}

async function refused(response: Response): Promise<never> {
  const { message = "" } = await response.json().catch(() => ({}));
  throw new GitHubError(`GitHub answered ${response.status}${message && `: ${message.replace(/\.$/, "")}`}.`);
}

function unreachable(): never {
  throw new GitHubError("GitHub couldn't be reached.");
}
