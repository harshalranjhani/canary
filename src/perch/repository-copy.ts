import { $ } from "bun";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { eachOf } from "./each-of.ts";
import { GitHubError, type Entry, type GitHub } from "./github.ts";

/** A repository's files as they are at one commit, on the Perch's disk. */
export type Copy = {
  folder: string;
  /** Every ordinary file, by its path in the repository. */
  files: string[];
  /** Every symbolic link. */
  links: string[];
  /** Packs everything, or only the files named. */
  tarball(only?: string[]): Promise<Buffer>;
  remove(): Promise<void>;
};

/** Copies a commit's files and makes sure, by git's own hash, that none is missing or different. */
export async function copyRepository(github: GitHub, commit: string, tree: string): Promise<Copy> {
  const folder = await mkdtemp(join(tmpdir(), "canary-copy-"));
  const git = new $.Shell().cwd(folder).env({ ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" });
  const remove = () => rm(folder, { recursive: true, force: true });
  const hash = async (submodules: Entry[] = []) => {
    await git`git add -Af .`.quiet();
    // A submodule stays the empty folder it is in a plain clone, but it counts in the hash.
    for (const { sha, path } of submodules) await git`git update-index --add --cacheinfo ${`160000,${sha},${path}`}`.quiet();
    return (await git`git write-tree`.text()).trim();
  };
  const held = async () =>
    (await git`git ls-files -s -z`.text())
      .split("\0")
      .filter(Boolean)
      .map((line) => {
        const [, mode, sha, path] = line.match(/^(\d+) (\w+) \d\t([^]+)$/)!;
        return { mode: mode!, sha: sha!, path: path! };
      });
  try {
    await git`tar xz --strip-components=1 < ${await github.tarball(commit)}`.quiet();
    await git`git init -q .`.quiet();
    // The repository's own rules would have git rewrite line endings, and the hash would never match.
    await writeFile(join(folder, ".git/info/attributes"), "* -text -ident -filter -working-tree-encoding\n");
    if ((await hash()) !== tree) {
      const submodules = await repair(github, tree, folder, await held());
      if ((await hash(submodules)) !== tree) throw new GitHubError("The copy GitHub gave isn't the same as the repository.");
    }
    const all = await held();
    const ofKind = (kind: string) => all.filter(({ mode }) => mode.startsWith(kind)).map(({ path }) => path);
    return {
      folder,
      files: ofKind("100"),
      links: ofKind("120"),
      tarball: async (only) => {
        const packing = only ? git`tar cz --null -T - < ${Buffer.from(only.join("\0"))}` : git`tar cz --exclude=./.git .`;
        return Buffer.from(await packing.arrayBuffer());
      },
      remove,
    };
  } catch (error) {
    await remove();
    throw error;
  }
}

/** GitHub leaves files marked "export-ignore" out of a tarball without a word, so they are read one by one. Answers with the submodules. */
async function repair(github: GitHub, tree: string, folder: string, held: { mode: string; sha: string; path: string }[]) {
  const { tree: entries, truncated } = await github.tree(tree);
  if (truncated) throw new GitHubError("The repository has too many files to copy.");
  const wanted = new Set(entries.map(({ path }) => path));
  for (const { path } of held) if (!wanted.has(path)) await rm(join(folder, path));

  const right = new Set(held.map(({ mode, sha, path }) => `${mode} ${sha} ${path}`));
  const wrong = entries.filter(({ type, mode, sha, path }) => type === "blob" && !right.has(`${mode} ${sha} ${path}`));
  await eachOf(wrong, async ({ mode, sha, path }) => {
    const file = join(folder, path);
    const content = await github.blob(sha);
    await rm(file, { force: true });
    await mkdir(dirname(file), { recursive: true });
    if (mode === "120000") await symlink(content.toString(), file);
    else await writeFile(file, content, { mode: mode === "100755" ? 0o755 : 0o644 });
  });
  return entries.filter(({ type }) => type === "commit");
}
