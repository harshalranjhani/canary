import type { ConnectorState } from "./connectors.ts";

/** What GitHub says of a commit, as far as Canary reads it. */
export type ListedCommit = {
  sha: string;
  commit: { message: string; committer: { date: string } };
  parents: { sha: string }[];
};
export type ChangedFile = { filename: string; status: string; additions: number; deletions: number };
export type DetailedCommit = ListedCommit & { files?: ChangedFile[] };
/** An issue or a pull request. */
export type Thread = { number: number; title: string; body: string | null; pull_request?: object };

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

const PAGE = 100; // the most GitHub lists at once
const ANSWER_MS = 20_000;

/** One repository, read through the GitHub connector. Canary only ever reads. */
export class GitHub {
  constructor(
    private connector: Extract<ConnectorState, { baseUrl: string }>,
    readonly repository: string,
  ) {}

  /** The newest commits, newest first. */
  async commits(most: number): Promise<ListedCommit[]> {
    const commits: ListedCommit[] = [];
    while (commits.length < most) {
      const page = await this.ask<ListedCommit[] | null>(`commits?per_page=${PAGE}&page=${commits.length / PAGE + 1}`, { 404: null, 409: [] });
      if (!page) throw new GitHubError(`GitHub has no repository called ${this.repository}, or this Canary can't see it.`, 404);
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

  /** `instead` holds what to answer for a status that isn't an error here. */
  private async ask<T>(path: string, instead: Record<number, T> = {}): Promise<T> {
    const trouble = () => {
      throw new GitHubError("GitHub couldn't be reached.");
    };
    const response = await fetch(`${this.connector.baseUrl}/repos/${this.repository}/${path}`, {
      headers: { accept: "application/vnd.github+json" },
      // Following it would leave the connector, and with it the Owner's sign-in.
      redirect: "manual",
      signal: AbortSignal.timeout(ANSWER_MS),
    }).catch(trouble);
    if (response.ok) return (await response.json().catch(trouble)) as T;
    if (response.status in instead) return instead[response.status] as T;
    if (response.status >= 300 && response.status < 400)
      throw new GitHubError(`${this.repository} has been renamed on GitHub. Ask for it by its new name.`, 404);
    const { message = "" } = await response.json().catch(() => ({}));
    throw new GitHubError(`GitHub answered ${response.status}${message && `: ${message.replace(/\.$/, "")}`}.`);
  }
}
