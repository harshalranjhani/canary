import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CURRENT } from "./arms.ts";
import { stream } from "./testing/fake-cage.ts";
import { afterTest, GREET, perchWith, readable, type Setup } from "./testing/harness.ts";
import { LocalCage } from "./testing/local-cage.ts";
import type { Commit, Repository } from "./testing/repository.ts";

// The jobs really run here, a dozen or more to a test, and a busy computer takes its time.
setDefaultTimeout(60_000);

test("a new Canary's page is private, and the Owner has one command to make it public and one to take that back", async () => {
  const { browser, sharing } = perchWith({});
  const before = await browser.sharing();
  expect(before.text).toStartWith("Your page is private");
  expect(before.command).toBe("fly sprites config update -o ada canary-perch --url-auth public");

  sharing.isPublic = true;
  const after = await browser.sharing();
  expect(after.text).toStartWith("Your page is public");
  expect(after.text).toContain("https://http--canary-perch--default--ada.sprites.test");
  expect(after.command).toBe("fly sprites config update -o ada canary-perch --url-auth sprite");
});

test("when it can't be seen whether the page is public the Owner is told so, and a Visitor never gets the command", async () => {
  const { browser, sharing } = perchWith({});
  expect(await browser.home()).not.toContain("--url-auth");
  sharing.unreadable = true;
  const { text, command } = await browser.sharing();
  expect(text).toContain("Canary couldn't see whether your page is public");
  expect(command).toBe("");
});

const NAME = "owner/greeter";
const TITLE = "Greet people by name";
const COMMITS: Commit[] = [
  { message: "Greet the world", files: { "greet.sh": "echo hello\n", "test/greet.test.sh": '[ "$(sh greet.sh)" = hello ]\n' } },
  {
    message: `${TITLE}\n\nGiven a name, say hello to it.\n\nSigned-off-by: Some Body <some.body@example.com>`,
    files: { "greet.sh": "echo hello $1\n", "test/name.test.sh": 'echo "checking names"; [ "$(sh greet.sh Ada)" = "hello Ada" ]\n' },
  },
  { message: "Explain how to greet", files: { "notes.txt": "Run greet.sh.\n", "test/again.test.sh": '[ "$(sh greet.sh)" = hello ]\n' } },
];
/** Fails its Task, saying and changing something. */
const AGENT = `echo 'echo wrong-guess' >greet.sh
cat <<'STREAM'
${stream([{ in: 100, out: 10, cost: 0.0001 }])}STREAM`;
/** All of what is in the repository, or was made of it, that a Run or a proof could show. */
const CODE = [TITLE, "say hello to it", "Some Body", "Reading <greet.ts> first.", "wrong-guess", "checking names", "test/", NAME, "Explain how to greet"];

/** A Canary with one proven Task from a repository, and one that was rejected. */
async function watching(isPrivate: boolean, options: Setup & { claude?: string } = {}) {
  const { claude = AGENT, ...setup } = options;
  const cage = new LocalCage(claude);
  afterTest(() => cage.remove());
  const repository: Repository = { name: NAME, commits: COMMITS, isPrivate };
  const test = 'for t in test/*.test.sh; do sh "$t" || exit 1; done';
  const canary = perchWith({ repository, proposals: [{ install: "", test }], tasks: [], cage, ...setup });
  await canary.browser.askForBuild(NAME);
  await canary.browser.built();
  for (const title of ["Explain how to greet", TITLE]) {
    await canary.browser.askForTask(NAME, title);
    await canary.browser.proven();
  }
  return { ...canary, cage, repository };
}

/** Every address either service has for a reader, asked of one of them. */
async function everything({ browser, perch }: Pick<Awaited<ReturnType<typeof watching>>, "browser" | "perch">, at: "page" | "owner") {
  const numbered = ["runs", "drills", "drill-runs", "songs"].flatMap((kind) => [1, 2, 3].map((n) => `/${kind}/${n}`));
  const paths = ["/", ...numbered, "/drills/1?replay=1", `/repositories/${NAME}/canary.yml`];
  const answers = await Promise.all(paths.map((path) => browser.open(path, at)));
  return answers.map(({ text, html }) => text + html).join("\n");
}

test("for a private repository the page service gives outcomes and causes, and nothing of the code whatever is asked for", async () => {
  const canary = await watching(true);
  const { browser } = canary;
  await browser.askForRun();
  const [square] = await browser.settled();
  expect(square!.state).toBe("failed");

  const seen = await everything(canary, "page");
  for (const code of CODE) expect(seen).not.toContain(code);

  const run = await browser.open(square!.href);
  expect(run.status).toBe(200);
  expect(run.text).toContain("Task 1: failed, wrong fix");
  expect(run.text).toContain("The agent changed code, and the task's own tests still fail.");
  expect(run.text).toContain("The repository is private");
  for (const heading of ["Request", "Transcript", "Diff", "Test output"]) expect(run.html).not.toContain(heading);

  expect(await browser.rows("evidence")).toContainEqual(["Task 1", "failed"]);
  expect((await browser.section("compared")).text).toContain("0 of 1 run passed");
  expect((await browser.firstScreen()).text).toContain("1 of the first 7 nights is in");
  expect((await browser.section("how")).text).not.toContain("written by hand");
});

test("the Owner of a private repository still sees everything", async () => {
  const canary = await watching(true);
  await canary.browser.askForRun();
  await canary.browser.settled();
  const seen = await everything(canary, "owner");
  for (const code of CODE) expect(seen).toContain(code);
});

test("for a public repository Visitors see everything the Owner sees, except the controls", async () => {
  const canary = await watching(false);
  const { browser } = canary;
  await browser.askForRun();
  const [square] = await browser.settled();
  const seen = await everything(canary, "page");
  for (const code of CODE) expect(seen).toContain(code);
  expect((await browser.open(square!.href)).html).toBe((await browser.open(square!.href, "owner")).html);
  const page = readable(await browser.home());
  expect(page).toContain(`${TITLE}: proven`);
  expect(page).toContain("Explain how to greet: rejected Its tests pass without the fix.");
  expect(page).toContain(`${NAME}: ready`);
  expect(await browser.home()).not.toMatch(/<form(?! method="dialog")/);
});

test("a drill on a private repository shows Visitors its squares and no more", async () => {
  // The first Run passes, so that there is something to make worse; the weaker model then fails.
  const claude = `[ "$ANTHROPIC_MODEL" = ${CURRENT.model} ] && echo 'echo hello $1' >greet.sh || echo 'echo wrong-guess' >greet.sh
[ "$ANTHROPIC_MODEL" = ${CURRENT.model} ] && by=StepFun || by="Io Net"
sed "s|${CURRENT.model}|$ANTHROPIC_MODEL|; s|StepFun|$by|" <<'STREAM'
${stream([{ in: 100, out: 10, cost: 0.0001 }])}STREAM`;
  const canary = await watching(true, { claude });
  const { browser, perch } = canary;
  await browser.askForRun();
  await browser.settled();
  const { address } = await browser.pressDrill("owner");
  await browser.drillOver(address);
  const seen = await browser.watch(new URL(new URL(address).pathname, perch.page).href);
  expect(seen).toMatchObject({ canary: "Quiet", squares: ["failed", "failed", "failed"] });
  expect(seen.text).toContain("Task 1");
  expect((await browser.open(seen.hrefs[0]!)).text).toContain("Task 1: failed, wrong fix");
  const all = await everything(canary, "page");
  for (const code of CODE) expect(all).not.toContain(code);
});

test("what went wrong on Canary's own side of a private repository's Run is for the Owner, since it can quote the agent", async () => {
  const { browser } = await watching(true, { claude: "echo 'cannot parse secret.ts' >&2; exit 1" });
  await browser.askForRun();
  await browser.settled();
  expect(await browser.home("owner")).toContain("cannot parse secret.ts");
  expect(await browser.home()).not.toContain("secret.ts");
  expect(await browser.ownTroubles()).toContain("Task 1");
  const [square] = await browser.squares("ours");
  expect((await browser.open(square!.href)).text).not.toContain("secret.ts");
});

test("a Song that names a private repository's Task is for the Owner only", async () => {
  // Passes until the Baseline is in, and never after it.
  const folder = mkdtempSync(join(tmpdir(), "canary-nights-"));
  afterTest(() => rmSync(folder, { recursive: true }));
  const claude = `echo >>${folder}/runs; [ $(wc -l <${folder}/runs) -le 7 ] && echo 'echo hello $1' >greet.sh
cat <<'STREAM'
${stream([{ in: 100, out: 10, cost: 0.0001 }])}STREAM`;
  const { browser, perch } = await watching(true, { claude, deepgram: "connected" });
  for (let day = 10; day <= 16; day++) await browser.nightOn(`2026-12-${day}`);
  expect(await browser.song()).toContain("1 of 1 run passed");
  await browser.nightOn("2026-12-17");
  expect((await browser.firstScreen()).text).toContain('"Task 1" always passed before');
  expect(await browser.song("owner")).toContain(TITLE);
  expect(await browser.songLink()).toBeNull();
  expect((await fetch(new URL((await browser.songLink("owner"))!, perch.page))).status).toBe(404);
});

test("a repository made private on GitHub shows outcomes only from the next Night, or as soon as Canary reads it again", async () => {
  const { browser, repository } = await watching(false);
  await browser.nightOn("2026-12-28");
  expect(await browser.home()).toContain(TITLE);
  repository.isPrivate = true;
  await browser.nightOn("2026-12-29");
  expect(await browser.home()).not.toContain(TITLE);
  repository.isPrivate = false;
  await browser.nightOn("2026-12-30");
  expect(await browser.home()).toContain(TITLE);
  repository.isPrivate = true;
  await browser.askForTask(NAME, "Explain how to greet");
  expect(await browser.home()).not.toContain(TITLE);
});

test("hand-written Tasks stay open beside a private repository's", async () => {
  const { browser } = await watching(true, { tasks: [GREET] });
  await browser.askForRun();
  await browser.settled();
  const titles = (await browser.rows("evidence")).map(([title]) => title);
  expect(titles).toContain("Greet by name");
  expect(titles).toContain("Task 2");
  expect((await browser.section("how")).text).toContain("1 of the 2 tasks here were written by hand");
});

test("the Owner reads which repositories Visitors would see only the outcomes of", async () => {
  expect((await (await watching(true)).browser.sharing()).text).toContain(`Of ${NAME}, which is private, Visitors see outcomes only`);
  expect((await (await watching(false)).browser.sharing()).text).not.toContain("outcomes only");
});

test("a repository that GitHub no longer shows counts as private, and one it can't be asked about stays as it was", async () => {
  const { browser, repository, connectors } = await watching(false);
  repository.refuses = { status: 502, message: "Bad Gateway" };
  await browser.nightOn("2026-12-27");
  connectors.github = "missing";
  await browser.nightOn("2026-12-28");
  expect(await browser.home()).toContain(TITLE);
  connectors.github = "connected";
  repository.refuses = { status: 404, message: "Not Found" };
  await browser.nightOn("2026-12-29");
  expect(await browser.home()).not.toContain(TITLE);
});
