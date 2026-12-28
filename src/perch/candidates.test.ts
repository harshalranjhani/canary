import { expect, test } from "bun:test";
import { perchWith } from "./testing/harness.ts";
import type { Commit } from "./testing/repository.ts";

const REPOSITORY = "owner/clock";
const lines = (count: number, word = "line") => Array.from({ length: count }, (_, i) => `${word} ${i}\n`).join("");

const FIRST: Commit = {
  message: "Tell the time from a clock face",
  files: { "src/clock.ts": lines(10), "test/clock.test.ts": lines(5) },
};

const candidatesOf = (...commits: Commit[]) =>
  perchWith({ repository: { name: REPOSITORY, commits: [FIRST, ...commits] } }).browser.askForCandidates(REPOSITORY);

test("only commits that changed a test file and another file are listed, each with its reason", async () => {
  const { best, others } = await candidatesOf(
    { message: "Show seconds when asked for them", files: { "src/clock.ts": lines(14), "test/clock.test.ts": lines(8) } },
    { message: "Describe the clock in the readme", files: { "README.md": lines(3) } },
    { message: "Cover the midnight edge case", files: { "test/midnight.test.ts": lines(6) } },
  );
  expect(others).toEqual([]);
  expect(best).toHaveLength(1);
  expect(best[0]).toContain("Show seconds when asked for them");
  expect(best[0]).toContain("Changes 4 lines in 1 file, with 1 test file. The message says what was wanted.");
});

const files = (count: number, text = "one line\n") =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`src/part${i}.ts`, text]));

const sizes: [string, Record<string, string>, boolean][] = [
  ["199 lines changed outside tests", { "src/new.ts": lines(199), "test/new.test.ts": lines(3) }, true],
  ["200 lines changed outside tests", { "src/new.ts": lines(200), "test/new.test.ts": lines(3) }, false],
  ["any number of lines changed in tests", { "src/new.ts": lines(5), "test/new.test.ts": lines(900) }, true],
  ["8 files changed", { ...files(7), "test/new.test.ts": lines(3) }, true],
  ["9 files changed", { ...files(8), "test/new.test.ts": lines(3) }, false],
];
for (const [what, changed, listed] of sizes) {
  test(`a commit with ${what} is ${listed ? "listed" : "left out"}`, async () => {
    const { best } = await candidatesOf({ message: "Ring a bell on the hour", files: changed });
    expect(best).toHaveLength(listed ? 1 : 0);
  });
}

const said: [string, boolean][] = [
  ["Show days in long durations", true],
  ["fix: keep the login redirect", true],
  ["Support Node.js", true],
  ["長い期間に日数を表示する", true],
  ["wip", false],
  ["fix tests", false],
  ["Update src/clock.ts", false],
  ["Fix acme/sundial#7", false],
  ["wip\n\n🤖 Generated with [Some Tool](https://example.com)", false],
  ["fix\n\n(cherry picked from commit 0123456789abcdef0123456789abcdef01234567)", false],
  ["Address review comments", false],
  ["chore: release v1.4.2", false],
  ["misc fixes\n\nSigned-off-by: Some Body <some.body@example.com>", false],
  ["fixes\n\nhttps://example.com/what/this/is/about", false],
];
for (const [message, listed] of said) {
  test(`a commit saying ${JSON.stringify(message)} is ${listed ? "listed" : "left out"}`, async () => {
    const { best } = await candidatesOf({ message, files: { "src/a.ts": "a\n", "test/a.test.ts": "a\n" } });
    expect(best).toHaveLength(listed ? 1 : 0);
  });
}

const issues = {
  7: { title: "Alarm rings twice at noon", body: null },
  8: { title: "Snooze the alarm for ten minutes", body: "Pressing the bell should snooze it.", pull: true },
  9: { title: "wip", body: null, pull: true },
};
const small = { "src/alarm.ts": "ring\n", "test/alarm.test.ts": "rings\n" };

const linked: [string, Commit, string | null][] = [
  ["links to an issue that says it", { message: "Fix #7", files: small }, "Issue #7 says what was wanted: “Alarm rings twice at noon”"],
  [
    "links to an issue by its address",
    { message: `Fixed\n\nhttps://github.com/${REPOSITORY}/issues/7`, files: small },
    "Issue #7 says what was wanted",
  ],
  [
    "came from a pull request that says it",
    { message: "wip", files: small, pull: 8 },
    "Pull request #8 says what was wanted: “Snooze the alarm for ten minutes”",
  ],
  ["came from a pull request that doesn't say it either", { message: "wip", files: small, pull: 9 }, null],
  ["links to an issue that isn't there", { message: "Fix #70", files: small }, null],
  ["links to an issue by its repository's name", { message: `Fix ${REPOSITORY}#7`, files: small }, "Issue #7 says what was wanted"],
  ["links to another repository's issue", { message: "Fix other/clock#7", files: small }, null],
];
for (const [what, commit, reason] of linked) {
  test(`a commit whose message is vague but ${what} is ${reason ? "listed" : "left out"}`, async () => {
    const { best } = await perchWith({
      repository: { name: REPOSITORY, commits: [FIRST, commit], issues },
    }).browser.askForCandidates(REPOSITORY);
    expect(best).toHaveLength(reason ? 1 : 0);
    if (reason) expect(best[0]).toContain(reason);
  });
}

test("a merged pull request is listed once, not again as the one commit it brought in", async () => {
  const { best, others } = await candidatesOf({
    message: "Merge pull request #8 from owner/snooze\n\nSnooze the alarm",
    files: {},
    branch: [{ message: "Snooze the alarm for ten minutes", files: small }],
  });
  expect([...best, ...others]).toHaveLength(1);
});

test("bringing a branch up to date is not a Task, whichever pull request it was part of", async () => {
  const { best } = await perchWith({
    repository: {
      name: REPOSITORY,
      issues,
      commits: [
        FIRST,
        {
          message: "Merge branch 'main' into snooze-the-alarm",
          files: {},
          branch: [{ message: "wip", files: small }],
          pull: 8,
        },
      ],
    },
  }).browser.askForCandidates(REPOSITORY);
  expect(best).toEqual([]);
});

const good = (i: number): Commit => ({
  message: `Show the time in city ${i}\n\nThe clock only knows its own city. It should show the local time there beside it.`,
  files: { [`src/city${i}.ts`]: "city\n", [`test/city${i}.test.ts`]: "city\n" },
});

test("the best ten are marked, and the others are still listed", async () => {
  const { best, others, text } = await candidatesOf(
    ...Array.from({ length: 10 }, (_, i) => good(i)),
    { message: "Explain the alarm in the readme", files: { "README.md": "alarm\n", "test/readme.test.ts": "alarm\n" } },
    { message: "Show the moon phase", files: { "src/moon.ts": lines(190), "test/moon.test.ts": "moon\n" } },
  );
  expect(text).toContain("12 of the last 13 commits would make good tasks");
  expect(best).toHaveLength(10);
  // Of equals the newest comes first.
  expect(best[0]).toContain("Show the time in city 9");
  expect(best[9]).toContain("Show the time in city 0");
  expect(others).toHaveLength(2);
  expect(others[0]).toContain("Show the moon phase");
  expect(others[1]).toContain("Explain the alarm in the readme");
});

test("a repository with no good candidates says so, and why", async () => {
  const { status, text, html } = await candidatesOf(
    { message: "Describe the clock in the readme", files: { "README.md": lines(3) } },
    { message: "Draw the clock again from scratch", files: { "src/face.ts": lines(300), "test/face.test.ts": lines(3) } },
    { message: "wip", files: small },
  );
  expect(status).toBe(200);
  expect(text).toContain("Canary read the last 4 commits, and none would make a good task.");
  expect(text).toContain("A good task is a small commit that changed code and its tests together and says what was wanted.");
  expect(text).toContain("1 didn't change tests and other files together");
  expect(text).toContain("1 had no commit before it");
  expect(text).toContain("1 was too big");
  expect(text).toContain("1 didn't say what was wanted");
  expect(html).not.toContain("<ol");
});

test("a repository with no commits says so", async () => {
  const { text } = await perchWith({ repository: { name: REPOSITORY, commits: [] } }).browser.askForCandidates(REPOSITORY);
  expect(text).toContain("owner/clock has no commits yet.");
});

test("a commit that only deletes tests is left out, since nothing is left to check with", async () => {
  const { best } = await candidatesOf({
    message: "Drop the clock face for good",
    files: { "src/clock.ts": null, "test/clock.test.ts": null },
  });
  expect(best).toEqual([]);
});

test("one candidate is listed in the singular", async () => {
  const { text } = await candidatesOf(good(1));
  expect(text).toContain("1 of the last 2 commits would make a good task.");
});

test("the last 300 commits are read, and nothing older", async () => {
  const filler = (count: number) =>
    Array.from({ length: count }, (_, i): Commit => ({ message: "wip", files: { "notes.md": `${count} ${i}\n` } }));
  const { best, text } = await candidatesOf(good(1), ...filler(1), good(2), ...filler(299));
  expect(text).toContain("1 of the last 300 commits");
  expect(best[0]).toContain("Show the time in city 2");
});

test("a commit's own words can't add anything to the page", async () => {
  const { html, best } = await candidatesOf({ message: "Show <script>alert(1)</script> as text", files: small });
  expect(html).not.toContain("<script>alert");
  expect(best[0]).toContain("Show <script>alert(1)</script> as text");
});

for (const [github, words, href] of [
  ["missing", "GitHub isn't connected.", "https://fly.test/connectors/new?type=github"],
  ["restricted", "GitHub is connected, but not to this Canary: sprite is missing required labels: perch.", "https://fly.test/connectors/github"],
] as const) {
  test(`with GitHub ${github}, the Owner gets the link that connects it`, async () => {
    const { status, text, html } = await perchWith({ github }).browser.askForCandidates(REPOSITORY);
    expect(status).toBe(409);
    expect(text).toContain(words);
    expect(html).toContain(`href="${href}"`);
  });
}

test("a repository GitHub doesn't show this Canary is said to be missing", async () => {
  const { browser } = perchWith({ repository: { name: REPOSITORY, commits: [FIRST] } });
  const { status, text } = await browser.askForCandidates("owner/sundial");
  expect(status).toBe(404);
  expect(text).toContain("GitHub has no repository called owner/sundial, or this Canary can't see it.");
});

for (const name of ["", "clock", "owner/clock/commits", "../user", "owner/..", "owner/clock?x=1"]) {
  test(`${JSON.stringify(name)} is not taken for a repository's name`, async () => {
    const { browser } = perchWith({ repository: { name: REPOSITORY, commits: [FIRST] } });
    const { status, text } = await browser.askForCandidates(name);
    expect(status).toBe(400);
    expect(text).toContain("Name a repository as owner/name.");
  });
}

test("when GitHub refuses, the Owner sees what it said", async () => {
  const refuses = { status: 403, message: "API rate limit exceeded" };
  const { browser } = perchWith({ repository: { name: REPOSITORY, commits: [FIRST], refuses } });
  const { status, text } = await browser.askForCandidates(REPOSITORY);
  expect(status).toBe(502);
  expect(text).toContain("GitHub answered 403: API rate limit exceeded.");
});

test("a Visitor can't look for candidates", async () => {
  const { browser, perch } = perchWith({ repository: { name: REPOSITORY, commits: [FIRST, good(1)] } });
  expect(await browser.home()).not.toContain("candidates");
  const response = await fetch(new URL(`/candidates?repository=${REPOSITORY}`, perch.page));
  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain("Show the time");
});

const pairs: [string, string, boolean][] = [
  ["billing/models.py", "billing/tests.py", true],
  ["src/lib.rs", "src/tests.rs", true],
  ["index.js", "test.js", true],
  ["lib/Clock.pm", "t/clock.t", true],
  ["src/clock.cc", "src/clock_unittest.cc", true],
  ["src/Clock.java", "src/test/java/ClockTest.java", true],
  ["src/clock.go", "src/clock_test.go", true],
  ["src/clock.ts", "spec/openapi.yaml", false],
  ["src/clock.ts", "test/README.md", false],
  ["test/fixtures/table.md", "test/table.test.ts", false],
  ["src/latest.ts", "src/contest.ts", false],
];
for (const [one, other, listed] of pairs) {
  test(`a commit changing ${one} and ${other} is ${listed ? "listed" : "left out"}`, async () => {
    const { best } = await candidatesOf({ message: "Ring a bell on the hour", files: { [one]: "a\n", [other]: "b\n" } });
    expect(best).toHaveLength(listed ? 1 : 0);
  });
}

test("a renamed repository is said to be renamed, and not followed outside the connector", async () => {
  const refuses = { status: 301, message: "Moved Permanently" };
  const { browser } = perchWith({ repository: { name: REPOSITORY, commits: [FIRST], refuses } });
  const { status, text } = await browser.askForCandidates(REPOSITORY);
  expect(status).toBe(404);
  expect(text).toContain("owner/clock has been renamed on GitHub. Ask for it by its new name.");
});
