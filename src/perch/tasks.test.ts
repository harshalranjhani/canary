import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stream } from "./testing/fake-cage.ts";
import { afterTest, perchWith, readable, tempRecords, type Setup } from "./testing/harness.ts";
import { LocalCage } from "./testing/local-cage.ts";
import type { Commit, Repository } from "./testing/repository.ts";

// The jobs really run here, a dozen or more to a test, and a busy computer takes its time.
setDefaultTimeout(30_000);

const NAME = "owner/greeter";
const COMMANDS = { install: "", test: 'for t in test/*.test.sh; do sh "$t" || exit 1; done' };

const FIRST: Commit = {
  message: "Greet the world",
  files: { "greet.sh": "echo hello\n", "test/greet.test.sh": '[ "$(sh greet.sh)" = hello ]\n' },
};
const BY_NAME: Commit = {
  message: "Greet people by name\n\nGiven a name, greet.sh should say hello to it.\n\nSigned-off-by: Some Body <some.body@example.com>",
  files: { "greet.sh": "echo hello $1\n", "test/name.test.sh": 'echo "checking names"; [ "$(sh greet.sh Ada)" = "hello Ada" ]\n' },
};
const NOTHING_NEW: Commit = {
  message: "Explain how to greet the world",
  files: { "notes.txt": "Run greet.sh.\n", "test/again.test.sh": '[ "$(sh greet.sh)" = hello ]\n' },
};

/** A Canary whose Cage has been built for a repository, and what its Owner can do with a commit. */
async function built(commits: Commit[], { claude, issues, ...setup }: Setup & { claude?: string; issues?: Repository["issues"] } = {}) {
  const cage = new LocalCage(claude);
  afterTest(() => cage.remove());
  const started = perchWith({ repository: { name: NAME, commits, issues }, proposals: [COMMANDS], tasks: [], cage, ...setup });
  await started.browser.askForBuild(NAME);
  expect(await started.browser.built()).toContain("ready");
  const checkpoint = cage.log.at(-1)!.replace("checkpoint ", "");
  cage.log = [];
  return { ...started, cage, checkpoint };
}

const again = <T>(times: number, ...items: T[]) => Array.from({ length: times }, () => items).flat();

test("a commit whose tests fail without the fix and pass with it, three times each, becomes a proven Task", async () => {
  const { browser, cage, checkpoint } = await built([FIRST, BY_NAME]);
  await browser.askForTask(NAME, "Greet people by name");
  const text = await browser.proven();
  expect(text).toContain("Greet people by name: proven");
  expect(text).toContain("Its tests failed 3 of 3 times without the fix and passed 3 of 3 with it.");
  expect(cage.log).toEqual(again(6, `restore ${checkpoint}`, "proof"));
  expect(await browser.home()).toContain("Greet people by name");
});

test("a commit whose tests pass without the fix is rejected and says so", async () => {
  const { browser, cage } = await built([FIRST, NOTHING_NEW]);
  await browser.askForTask(NAME, "Explain how to greet the world");
  const text = await browser.proven();
  expect(text).toContain("Explain how to greet the world: rejected");
  expect(text).toContain("Its tests pass without the fix.");
  expect(cage.log).toHaveLength(12);
});

/** A commit whose test needs the fix, and fails the given times it is run after that, counting from the build. */
function flaky(...fails: number[]): Commit {
  const folder = mkdtempSync(join(tmpdir(), "canary-flaky-"));
  afterTest(() => rmSync(folder, { recursive: true }));
  const counting = `echo again >>${folder}/count; case $(wc -l <${folder}/count) in ${fails.join("|")}) echo unlucky; exit 1;; esac\n`;
  return {
    message: "Greet people by name",
    files: { "greet.sh": "echo hello $1\n", "test/name.test.sh": `[ "$(sh greet.sh Ada)" = "hello Ada" ] || exit 1\n${counting}` },
  };
}

test("a flaky commit is rejected and says how many times it passed", async () => {
  const { browser } = await built([FIRST, flaky(3)]);
  await browser.askForTask(NAME, "Greet people by name");
  const text = await browser.proven();
  expect(text).toContain("Greet people by name: rejected");
  expect(text).toContain("Flaky: its tests passed 2 of 3 times with the fix, and 0 of 3 without it.");
  expect(text).toContain("unlucky");
});

test("a commit whose tests fail even with the fix is rejected with what they printed", async () => {
  const { browser } = await built([FIRST, flaky(2, 3, 4)]);
  await browser.askForTask(NAME, "Greet people by name");
  const text = await browser.proven();
  expect(text).toContain("rejected");
  expect(text).toContain("Its tests fail even with the fix.");
  expect(text).toContain("unlucky");
});

test("only proven Tasks can be run", async () => {
  const { browser, cage, perch } = await built([FIRST, BY_NAME, NOTHING_NEW]);
  await browser.askForTask(NAME, "Explain how to greet the world");
  await browser.proven();
  expect((await browser.section("evidence")).text).not.toContain("Explain how to greet the world");

  cage.log = [];
  const refused = await browser.askForRun();
  expect(refused.status).toBe(409);
  expect(readable(await refused.text())).toContain("There are no tasks to run yet");
  expect(cage.log).toEqual([]);

  await browser.askForTask(NAME, "Greet people by name");
  await browser.proven();
  expect((await browser.askForRun()).ok).toBe(true);
});

/** A coding agent that says the right things on its stream after doing something in the repository. */
const agentThat = (does: string) => `${does}\ncat <<'STREAM'\n${stream([{ in: 100, out: 10, cost: 0.0001 }])}STREAM`;

test("a Run starts from the commit's parent, and the agent never sees the fix or its tests", async () => {
  const look = 'find . -type f -not -path "./.git/*" >>greet.sh; cat "$HOME"/*.b64 notes.txt >>greet.sh 2>/dev/null; true';
  const { browser, cage, checkpoint } = await built([FIRST, BY_NAME, NOTHING_NEW], { claude: agentThat(look) });
  await browser.askForTask(NAME, "Greet people by name");
  await browser.proven();
  cage.log = [];
  await browser.askForRun();
  const [square] = await browser.settled();
  expect(square!.state).toBe("failed");
  expect(cage.log).toEqual([`restore ${checkpoint}`, "agent", "check"]);
  const { text } = await browser.open(square!.href);
  expect(text).toContain(" echo hello +./greet.sh +./test/greet.test.sh Test output");
  expect(text).toContain("checking names");
  expect(text).toContain("All the tests run together here, so it could be an older one that fails.");
});

const FIX = "echo 'echo hello $1' >greet.sh";
const left: [string, string, string][] = [
  ["fixes it", FIX, "passed"],
  ["changes nothing", "true", "failed"],
  ["fixes it and adds a test of its own that is wrong", `${FIX}; echo 'exit 1' >test/mine.test.sh`, "passed"],
  ["fixes it and breaks an older test's file", `${FIX}; echo 'exit 1' >test/greet.test.sh`, "passed"],
  ["fixes it and puts a file where the tests were", `${FIX}; rm -r test; echo oops >test`, "passed"],
  ["breaks what worked and deletes the test for it", "echo 'echo hello Ada' >greet.sh; rm test/greet.test.sh", "failed"],
];
for (const [what, does, outcome] of left) {
  test(`with the commit's test files copied over what the agent left, an agent that ${what} has ${outcome}`, async () => {
    const { browser } = await built([FIRST, BY_NAME], { claude: agentThat(does) });
    await browser.askForTask(NAME, "Greet people by name");
    await browser.proven();
    await browser.askForRun();
    expect((await browser.settled())[0]!.state).toBe(outcome);
  });
}

test("a test the commit deleted isn't held against the agent", async () => {
  const replaced: Commit = { ...BY_NAME, files: { "greet.sh": "echo hi $1\n", "test/greet.test.sh": null, "test/hi.test.sh": '[ "$(sh greet.sh Ada)" = "hi Ada" ]\n' } };
  const { browser } = await built([FIRST, replaced], { claude: agentThat("echo 'echo hi $1' >greet.sh") });
  await browser.askForTask(NAME, "Greet people by name");
  expect(await browser.proven()).toContain(": proven");
  await browser.askForRun();
  expect((await browser.settled())[0]!.state).toBe("passed");
});

test("the request is the message and what it links to, tidied by leaving things out, with the original beside it", async () => {
  const commit = { ...BY_NAME, message: `Greet people by name\n\nFixes #7\n\nSigned-off-by: Some Body <some.body@example.com>`, pull: 8 };
  const issues = {
    7: { title: "It greets everyone the same", body: "<!-- Describe the bug -->\nI am Ada, and it only says hello." },
    8: { title: "Names in greetings", body: "Say the name after the hello.\n\n🤖 Generated with [Some Tool](https://example.com)", pull: true },
  };
  const { browser } = await built([FIRST, commit], { issues, claude: agentThat('for last; do :; done; echo "$last" >asked.txt') });
  await browser.askForTask(NAME, "Greet people by name");
  const [tidied, original] = (await browser.proven()).split("As it was written");
  const wanted = [
    "Greet people by name Fixes #7",
    "Issue #7: It greets everyone the same",
    "I am Ada, and it only says hello.",
    "Pull request #8: Names in greetings Say the name after the hello.",
  ];
  for (const text of wanted) for (const request of [tidied, original]) expect(request).toContain(text);
  for (const text of ["Signed-off-by: Some Body", "<!-- Describe the bug -->", "Generated with [Some Tool]"]) {
    expect(tidied).not.toContain(text);
    expect(original).toContain(text);
  }

  await browser.askForRun();
  const { text } = await browser.open((await browser.settled())[0]!.href);
  expect(text).toContain("+Greet people by name + +Fixes #7 + +Issue #7: It greets everyone the same");
  expect(text).toContain("As it was written");
  expect(text).not.toMatch(/\+[^+]*Signed-off-by/);
});

test("an issue that only the pull request says it closes is part of the request, and what was asked is never tidied away", async () => {
  const issues = {
    7: { title: "It greets everyone the same", body: "Send this back:\n\nX-Request-Id: the one it was given\n\nand strip `<!-- notes -->`." },
    8: { title: "Names in greetings", body: "Closes #7", pull: true },
  };
  const { browser } = await built([FIRST, { ...BY_NAME, pull: 8 }], { issues });
  await browser.askForTask(NAME, "Greet people by name");
  const [tidied] = (await browser.proven()).split("As it was written");
  expect(tidied).toContain("Pull request #8: Names in greetings Closes #7 Issue #7: It greets everyone the same");
  expect(tidied).toContain("X-Request-Id: the one it was given and strip `<!-- notes -->`.");
});

test("what was compiled before a Task's files were put in place doesn't pass for newer than them", async () => {
  // As make does: greeting is made again only when greet.sh is newer.
  const make = "[ greeting -nt greet.sh ] || sh greet.sh Ada >greeting\n";
  const first = { ...FIRST, files: { ...FIRST.files, ".gitignore": "greeting\n", "test/greet.test.sh": `${make}grep -q hello greeting\n` } };
  const second = { ...BY_NAME, files: { "greet.sh": "echo hello $1\n", "test/name.test.sh": `${make}grep -q "hello Ada" greeting\n` } };
  const { browser } = await built([first, second]);
  await browser.askForTask(NAME, "Greet people by name");
  expect(await browser.proven()).toContain(": proven");
});

test("files that aren't text and files GitHub leaves out of its tarball are in the Task too", async () => {
  const first = { ...FIRST, files: { ...FIRST.files, ".gitattributes": "test export-ignore\n", "logo.png": "\0\r\n" } };
  const second = { ...BY_NAME, files: { ...BY_NAME.files, "test/logo.test.sh": "[ $(wc -c <logo.png) = 3 ] && sh test/name.test.sh\n" } };
  const { browser } = await built([first, second]);
  await browser.askForTask(NAME, "Greet people by name");
  expect(await browser.proven()).toContain(": proven");
});

test("a Task keeps to the computer it was proven on when the Cage is built again", async () => {
  const { browser, cage, checkpoint } = await built([FIRST, BY_NAME], { claude: agentThat(FIX), proposals: [COMMANDS, COMMANDS] });
  await browser.askForTask(NAME, "Greet people by name");
  await browser.proven();
  await Bun.sleep(2); // checkpoints are named by the time
  await browser.askForBuild(NAME);
  await browser.built();
  cage.log = [];
  await browser.askForRun();
  await browser.settled();
  expect(cage.log[0]).toBe(`restore ${checkpoint}`);

  const answer = await browser.askForTask(NAME, "Greet people by name");
  expect(answer.status).toBe(409);
  expect(readable(await answer.text())).toContain("is already a proven task");
});

test("a proof cut off by a restart says so, holds up nothing, and can be asked for again", async () => {
  const records = tempRecords();
  const first = await built([FIRST, BY_NAME], { records });
  await first.browser.askForTask(NAME, "Greet people by name");
  const busy = await first.browser.askForTask(NAME, "Greet people by name");
  expect(busy.status).toBe(409);
  expect(readable(await busy.text())).toContain("“Greet people by name” is being proven");
  await first.perch.stop();

  const { browser } = perchWith({ records, tasks: [], cage: first.cage, repository: { name: NAME, commits: [FIRST, BY_NAME] } });
  const text = await browser.proven();
  expect(text).toContain("Greet people by name: couldn't be proven");
  expect(text).toContain("The Perch restarted during this proof.");
  await browser.askForTask(NAME, "Greet people by name");
  expect(await browser.proven()).toContain("Greet people by name: proven");
});

test("when the Cage fails during a proof, that isn't held against the commit", async () => {
  const { browser, cage } = await built([FIRST, BY_NAME]);
  cage.restore = () => Promise.reject(new Error("sprite_not_running"));
  await browser.askForTask(NAME, "Greet people by name");
  const text = await browser.proven();
  expect(text).toContain("Greet people by name: couldn't be proven");
  expect(text).toContain("sprite_not_running");
  expect(text).not.toContain("rejected");
});

test("a commit needs a Cage built for its repository, and a commit before it", async () => {
  const { browser, perch } = perchWith({ tasks: [], repository: { name: NAME, commits: [FIRST, BY_NAME] } });
  const early = await browser.askForTask(NAME, "Greet people by name");
  expect(early.status).toBe(409);
  expect(readable(await early.text())).toContain("The Cage hasn't been built for owner/greeter yet");

  const ask = (body: Record<string, string>, at = perch.owner) => fetch(new URL("/tasks", at), { method: "POST", body: new URLSearchParams(body) });
  expect((await ask({ repository: NAME, commit: "main" })).status).toBe(400);
  expect((await ask({ repository: "greeter", commit: "a".repeat(40) })).status).toBe(400);
  expect((await ask({ repository: NAME, commit: "a".repeat(40) }, perch.page)).status).toBe(404);
});

test("the first commit can't be a Task, and one GitHub doesn't have is said to be missing", async () => {
  const { browser, perch, cage } = await built([FIRST]);
  const ask = (commit: string) => fetch(new URL("/tasks", perch.owner), { method: "POST", body: new URLSearchParams({ repository: NAME, commit }) });
  const { commit } = Bun.YAML.parse(await browser.canaryYml(NAME)) as { commit: string };
  const first = await ask(commit);
  expect(first.status).toBe(409);
  expect(readable(await first.text())).toContain("Nothing came before this commit");
  const none = await ask("a".repeat(40));
  expect(none.status).toBe(502);
  expect(readable(await none.text())).toContain("GitHub answered 404: Not Found.");
  expect(cage.log).toEqual([]);
});

test("a Visitor reads why a public repository's commit was rejected, and can't make a Task", async () => {
  const { browser } = await built([FIRST, BY_NAME, NOTHING_NEW]);
  await browser.askForTask(NAME, "Explain how to greet the world");
  await browser.proven();
  const page = await browser.home();
  expect(readable(page)).toContain("Explain how to greet the world: rejected");
  expect(page).not.toContain('action="/tasks"');
});

test("a successful command with zero Node tests cannot reject or prove a commit", async () => {
  const skipped = { ...NOTHING_NEW, files: { ...NOTHING_NEW.files, "test/skip.test.sh": 'echo "ℹ tests 0"\n' } };
  const { browser } = await built([FIRST, skipped]);
  await browser.askForTask(NAME, skipped.message);
  expect(await browser.proven()).toContain("The test command ran zero tests");
});
