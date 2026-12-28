import { isTest, linkedThreads, nameThread } from "./candidates.ts";
import type { GitHub } from "./github.ts";
import type { Pack } from "./kit.ts";
import type { Repository } from "./records.ts";
import { copyRepository, type Copy } from "./repository-copy.ts";
import type { CommitTask } from "./tasks.ts";
import { withoutBoilerplate } from "./wording.ts";

/** What the Task made from a commit is called, whether or not it has been made. */
export const commitTaskId = (repository: string, sha: string) => `${repository.toLowerCase()}@${sha}`;

/** Reads what a commit asked for and makes it a Task, or null when no commit came before it to start from. */
export async function readTask(github: GitHub, sha: string, built: NonNullable<Repository["built"]>): Promise<CommitTask | null> {
  const commit = await github.commit(sha);
  // A merge starts from the branch it was merged into.
  const parent = commit.parents[0]?.sha;
  if (!parent) return null;

  const parts = [commit.commit.message];
  const seen = new Set<number>();
  for await (const thread of linkedThreads(commit, github)) {
    if (seen.has(thread.number)) continue;
    seen.add(thread.number);
    parts.push(`${nameThread(thread)}: ${thread.title}\n\n${thread.body ?? ""}`.trim());
  }
  const original = parts.join("\n\n");
  const request = parts.map(tidy).filter(Boolean).join("\n\n") || original;
  return {
    id: commitTaskId(github.repository, sha),
    title: request.split("\n")[0]!,
    request,
    original,
    repository: github.repository,
    commit: sha,
    parent,
    testCommand: built.test,
    checkpoint: built.checkpoint,
  };
}

/** Only ever leaves words out, so it can't add a hint about the fix. */
function tidy(text: string) {
  return withoutBoilerplate(text.replaceAll("\r\n", "\n"), "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Copies a Task's files from GitHub: what it keeps, and the whole repository with the fix, which only the proof may use. */
export async function packTask(github: GitHub, { commit, parent }: CommitTask): Promise<{ pack: Pack; fixed: string }> {
  const copy = async (sha: string) => copyRepository(github, sha, (await github.commit(sha)).commit.tree.sha);
  const before = await copy(parent);
  try {
    const after = await copy(commit);
    try {
      const testsOf = ({ files, links }: Copy) => [...files, ...links].filter((filename) => isTest({ filename }));
      const tests = testsOf(after);
      const pack = {
        start: (await before.tarball()).toString("base64"),
        tests: (await after.tarball(tests)).toString("base64"),
        testFiles: [...new Set([...tests, ...testsOf(before)])],
      };
      return { pack, fixed: (await after.tarball()).toString("base64") };
    } finally {
      await after.remove();
    }
  } finally {
    await before.remove();
  }
}
