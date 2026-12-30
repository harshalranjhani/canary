import { expect, setDefaultTimeout, test } from "bun:test";
import { CHEAPEST, CURRENT, PREVIOUS } from "./arms.ts";
import { stream } from "./testing/fake-cage.ts";
import { afterTest, perchWith, readable, tempRecords, type Setup } from "./testing/harness.ts";
import { LocalCage } from "./testing/local-cage.ts";
import type { Commit, Repository } from "./testing/repository.ts";

// The jobs really run here, a dozen or more to a test, and a busy computer takes its time.
setDefaultTimeout(60_000);

const NAME = "owner/greeter";
const COMMANDS = { install: "", test: 'for t in test/*.test.sh; do sh "$t" || exit 1; done' };

const FIRST: Commit = {
  message: "Greet the world",
  files: { "greet.sh": "echo hello\n", "test/greet.test.sh": '[ "$(sh greet.sh)" = hello ]\n' },
};
const BY_NAME: Commit = {
  message: "Greet people by name\n\nGiven a name, greet.sh should say hello to it.",
  files: { "greet.sh": "echo hello $1\n", "test/name.test.sh": '[ "$(sh greet.sh Ada)" = "hello Ada" ]\n' },
};
const WAVE: Commit = {
  message: "Wave to people as well",
  files: { "wave.sh": "echo wave\n", "test/wave.test.sh": "[ -f wave.sh ]\n" },
};
const NOTHING_NEW: Commit = {
  message: "Explain how to greet the world",
  files: { "notes.txt": "Run greet.sh.\n", "test/again.test.sh": '[ "$(sh greet.sh)" = hello ]\n' },
};

/** A coding agent that makes the fix and says so on its stream, as whichever model it was asked to be. */
const fixesFor = (cost: number) => `echo 'echo hello $1' >greet.sh
sed "s|${CURRENT.model}|$ANTHROPIC_MODEL|" <<'STREAM'
${stream([{ in: 100, out: 10, cost }])}STREAM`;

/** A Canary nobody has set up yet. */
function empty({ commits = [FIRST, BY_NAME, NOTHING_NEW], others, runCosts = 0.002, ...options }: Setup & { commits?: Commit[]; others?: string[]; runCosts?: number } = {}) {
  const cage = new LocalCage(fixesFor(runCosts));
  afterTest(() => cage.remove());
  const repository: Repository = { name: NAME, commits, others };
  return { ...perchWith({ repository, proposals: [COMMANDS], tasks: [], arms: [CURRENT, PREVIOUS, CHEAPEST], cage, ...options }), cage };
}

test("with every default accepted, four clicks take an empty Canary to a finished first comparison", async () => {
  const { setup, cage, asked, browser } = empty();
  await setup.open();
  expect(setup.steps).toEqual(["1. Connect"]);
  await setup.press("Continue");
  expect(setup.steps).toEqual(["1. Connect", "2. Repository"]);
  await setup.press("Find tasks");
  expect(setup.steps).toEqual(["1. Connect", "2. Repository", "3. Tasks"]);
  await setup.press("Use these tasks");
  expect(setup.steps).toEqual(["1. Connect", "2. Repository", "3. Tasks", "4. Start"]);
  expect([cage.log, asked]).toEqual([[], []]);
  await setup.press("Start");
  expect(setup.clicks).toBe(4);

  const seen = await setup.until("The first comparison is done");
  expect(seen.some((text) => text.includes("Building the Cage"))).toBe(true);
  expect(seen.some((text) => text.includes("Being proven"))).toBe(true);
  expect(setup.candidates.map(({ text }) => text)).toEqual([
    expect.stringMatching(/^Greet people by name .* Proven\. Its tests failed 3 of 3 times without the fix/),
    expect.stringMatching(/^Explain how to greet the world .* Rejected\. Its tests pass without the fix\./),
  ]);
  const text = setup.step("start");
  expect(text).toContain("2 of 2 runs made");
  expect(text).toContain("deepseek-v4.1-flash-1214 · via OpenRouter (StepFun) 100% 1 of 1 run passed");
  expect(text).toContain("deepseek-v4.1-flash-1017 · via OpenRouter (StepFun) 100% 1 of 1 run passed");
  expect(text).not.toContain("PrimaLabs");
  expect((await browser.squares("grid")).map(({ state }) => state)).toEqual(["passed", "passed"]);
});

/** Goes as far as the last step, with every default accepted. */
async function toStart(setup: ReturnType<typeof empty>["setup"]) {
  await setup.open("/setup?step=repository");
  await setup.press("Find tasks");
  await setup.press("Use these tasks");
}

test("Connect shows what is connected and what is missing, each with its link, and notices a new connection by itself", async () => {
  const { setup, connectors } = empty({ connected: false, github: "restricted" });
  await setup.open();
  const text = setup.step("connect");
  expect(text).toContain("GitHub is connected, but not to this Canary");
  expect(text).toContain("OpenRouter isn't connected. Connect OpenRouter");
  expect(text).toContain("Deepgram isn't connected. Connect Deepgram");
  expect(text).toContain("Connect GitHub and OpenRouter to go on");
  for (const link of ["https://fly.test/connectors/github", "https://fly.test/connectors/new?type=openrouter", "https://fly.test/connectors/new?type=deepgram"])
    expect(setup.html).toContain(`href="${link}"`);
  // Asking for a later step doesn't get past it.
  await setup.open("/setup?step=repository");
  expect(setup.steps).toEqual(["1. Connect"]);
  expect(setup.text).not.toContain("Continue");

  connectors.openrouter = true;
  connectors.github = "connected";
  await setup.open();
  expect(setup.step("connect")).toContain("OpenRouter is connected. Manage OpenRouter");
  expect(setup.html).toContain('href="https://fly.test/connectors/openrouter"');
  expect(setup.step("connect")).toContain("Deepgram isn't connected");
  await setup.press("Continue");
  expect(setup.steps).toEqual(["1. Connect", "2. Repository"]);

  connectors.deepgram = "connected";
  await setup.open();
  expect(setup.step("connect")).toContain("Deepgram is connected.");
});

test("Repository offers every one of the Owner's repositories, the one pushed to last first", async () => {
  const others = Array.from({ length: 150 }, (_, i) => `owner/older-${i}`);
  const { setup } = empty({ others });
  await setup.open("/setup?step=repository");
  const offered = [...setup.html.matchAll(/<option value="([^"]+)"/g)].map(([, name]) => name!);
  expect(offered).toEqual([NAME, ...others]);

  await setup.press("Find tasks", (fields) => fields.set("repository", "owner/older-3"));
  expect(setup.status).toBe(404);
  expect(setup.text).toContain("GitHub has no repository called owner/older-3");
  expect(setup.html).toContain('href="/setup?step=repository"');
});

const many = (n: number) =>
  Array.from({ length: n }, (_, i): Commit => ({ message: `Greet the guests of table ${i}`, files: { "greet.sh": `echo hello ${i}\n`, [`test/table-${i}.test.sh`]: "true\n" } }));

test("Tasks lists every candidate with its reason and ticks the best ten, and the Owner's own ticks are kept", async () => {
  const { setup } = empty({ commits: [FIRST, ...many(12)] });
  await setup.open("/setup?step=repository");
  await setup.press("Find tasks");
  expect(setup.candidates.map(({ ticked }) => ticked)).toEqual([...Array(10).fill(true), false, false]);
  for (const { text } of setup.candidates) expect(text).toContain("The message says what was wanted.");

  const [first, last] = [setup.candidates[0]!, setup.candidates[11]!];
  await setup.press("Use these tasks", (fields) => {
    fields.delete("commit", first.sha);
    fields.append("commit", last.sha);
  });
  expect(setup.candidates.map(({ ticked }) => ticked)).toEqual([false, ...Array(9).fill(true), false, true]);
  await setup.press("Work out the cost again", (fields) => fields.delete("commit"));
  expect(setup.steps).toEqual(["1. Connect", "2. Repository", "3. Tasks"]);
  expect(setup.text).toContain("Tick at least one.");
});

test("a repository with no good commits says why, and another can be chosen", async () => {
  const { setup } = empty({ commits: [FIRST] });
  await setup.open("/setup?step=repository");
  await setup.press("Find tasks");
  expect(setup.step("candidates")).toContain("none would make a good task");
  expect(setup.text).toContain("Choose another");
  expect(setup.steps).not.toContain("4. Start");
});

test("Start shows what it will cost, and both sums the Owner changes are the ones used", async () => {
  const { setup, browser, cage } = empty({ commits: [FIRST, ...many(12)] });
  await toStart(setup);
  // Ten tasks for two agents, at the cent a run is guessed to cost.
  expect(setup.step("start")).toContain("First comparison: about $0.20. Then up to $5.00 a night. Nothing is spent until you press Start.");
  const ten = setup.candidates.filter(({ ticked }) => ticked);
  await setup.press("Work out the cost again", (fields) => fields.delete("commit", ten[0]!.sha));
  expect(setup.step("start")).toContain("about $0.18");

  for (const [name, sum] of [["first", "0"], ["first", "lots"], ["first", "0.01"], ["budget", ""], ["budget", "-1"]] as const) {
    await setup.press("Start", (fields) => fields.set(name, sum));
    expect(setup.status).toBe(400);
    await toStart(setup);
  }
  expect(cage.log).toEqual([]);
  expect(await browser.budget()).toBe("5.00");

  await setup.press("Start", (fields) => {
    fields.set("first", "0.5");
    fields.set("budget", "1.25");
  });
  expect(await browser.budget()).toBe("1.25");
});

test("the first comparison keeps to the sum the Owner gave it", async () => {
  const { setup, browser } = empty({ commits: [FIRST, BY_NAME, WAVE] });
  await toStart(setup);
  await setup.press("Start", (fields) => fields.set("first", "0.02"));
  await setup.until("The first comparison is done");
  expect(setup.step("start")).toContain("2 of 2 runs made");
  expect(setup.candidates.filter(({ text }) => text.includes(" Proven. "))).toHaveLength(2);
  expect(await browser.lastNight()).toContain("planned within $0.02");
});

const unusable: [string, object, string][] = [
  ["installed", { install: "echo no such package; exit 3", test: "true" }, "Installing failed. “echo no such package; exit 3” ended with 3."],
  ["tested", { install: "", test: "echo no such package; exit 4" }, "Testing failed. “echo no such package; exit 4” ended with 4."],
];
for (const [what, commands, reason] of unusable) {
  test(`a repository that can't be ${what} stops setup, says so, and another can be chosen`, async () => {
    const { setup, browser } = empty({ proposals: [commands, commands, commands] });
    await toStart(setup);
    await setup.press("Start");
    await setup.until("Setup stopped.");
    const text = setup.step("start");
    expect(text).toContain(`Canary couldn't get ${NAME} ready to run tasks in. ${reason}`);
    expect(text).toContain("What the Cage printed no such package");
    expect(await browser.squares()).toEqual([]);
    expect((await browser.firstScreen("owner")).action).toContain("Setup stopped: see why");

    await setup.press("Choose another repository");
    expect(setup.steps).toEqual(["1. Connect", "2. Repository"]);
  });
}

test("when no commit makes a fair task, setup stops and the ticks are still there to change", async () => {
  const { setup, browser } = empty({ commits: [FIRST, NOTHING_NEW] });
  await toStart(setup);
  await setup.press("Start");
  await setup.until("Setup stopped.");
  expect(setup.text).toContain("Rejected. Its tests pass without the fix.");
  expect(setup.step("start")).toContain("None of these commits makes a fair task");
  expect(await browser.squares()).toEqual([]);
  await setup.press("Go back and try again");
  expect(setup.steps).toHaveLength(4);
  expect(setup.candidates.map(({ ticked }) => ticked)).toEqual([true]);
});

test("while setup is under way nothing else starts, and one cut off by a restart carries on from where it was", async () => {
  const records = tempRecords();
  const first = empty({ records });
  await toStart(first.setup);
  await first.setup.press("Start");
  const again = await fetch(new URL("/runs", first.perch.owner), { method: "POST" });
  expect(again.status).toBe(409);
  await first.setup.until("Proven.");
  // The schedule asks again when it hears 503.
  const night = await first.browser.askForNight();
  expect(night.status).toBe(503);
  expect(readable(await night.text())).toContain("This Canary is being set up.");
  await first.perch.stop();

  first.cage.log = [];
  const { setup, asked } = empty({ records, cage: first.cage });
  await setup.open();
  expect(setup.step("start")).toContain("Setup stopped. The Perch restarted during setup.");
  await setup.press("Go back and try again");
  await setup.press("Start");
  await setup.until("The first comparison is done");
  expect(setup.step("start")).toContain("2 of 2 runs made");
  // The Cage was already built and the first Task already proven, so at most the other one's six are run,
  // besides one the stopped Perch may just have asked for.
  expect(asked).toEqual([]);
  expect(first.cage.log.filter((line) => line === "build")).toEqual([]);
  expect(first.cage.log.filter((line) => line === "proof").length).toBeLessThan(8);
});

test("the Owner's page leads to setup until it is done, and a Visitor's never does", async () => {
  const { setup, browser, perch } = empty({ commits: [FIRST, BY_NAME] });
  const says = async () => (await browser.firstScreen("owner")).action;
  expect(await says()).toContain("Set up your Canary");
  expect((await browser.firstScreen()).html).not.toContain("/setup");
  expect((await fetch(new URL("/setup", perch.page))).status).toBe(404);
  await toStart(setup);
  await setup.press("Start");
  expect(await says()).toContain("See how setup is going");
  await setup.until("The first comparison is done");
  expect((await browser.firstScreen("owner")).html).not.toContain("/setup");
});

test("runs that cost more than guessed still make a whole comparison, and one the limit cuts short can be started again", async () => {
  const { setup, browser } = empty({ commits: [FIRST, BY_NAME], runCosts: 0.015 });
  await toStart(setup);
  expect(setup.step("start")).toContain("about $0.02");
  await setup.press("Start", (fields) => fields.set("first", "0.02"));
  await setup.until("The first comparison was cut short");
  expect(setup.step("start")).toContain("1 of 2 runs made. The rest no longer fit the budget.");
  expect((await browser.firstScreen("owner")).action).toContain("Setup stopped: see why");

  await setup.press("Go back and try again");
  await setup.press("Start");
  await setup.until("The first comparison is done");
  expect(setup.step("start")).toContain("2 of 2 runs made");
});

test("a commit the Owner unticks after an earlier try isn't used, although it was proven", async () => {
  const { setup, browser, connectors } = empty({ commits: [FIRST, BY_NAME, WAVE] });
  await toStart(setup);
  await setup.press("Start");
  await setup.until("Proven.");
  connectors.openrouter = false;
  await setup.until("Setup stopped. OpenRouter isn't connected.");
  connectors.openrouter = true;
  expect(await browser.home()).toContain("Wave to people as well");

  await setup.press("Go back and try again");
  const wave = setup.candidates.find(({ text }) => text.includes("Wave"))!;
  await setup.press("Start", (fields) => fields.delete("commit", wave.sha));
  await setup.until("The first comparison is done");
  expect(await browser.home()).toContain("Greet people by name");
  expect(await browser.home()).not.toContain("Wave to people as well");
});

test("when the Cage fails during every proof, setup doesn't blame the commits", async () => {
  const { setup, cage } = empty();
  const restore = cage.restore.bind(cage);
  cage.restore = (checkpoint) => (checkpoint === "built" ? restore(checkpoint) : Promise.reject(new Error("sprite_not_running")));
  await toStart(setup);
  await setup.press("Start");
  await setup.until("Setup stopped.");
  expect(setup.step("start")).toContain("Canary couldn't find out whether these commits make fair tasks.");
  expect(setup.step("candidates")).toContain("Couldn't be proven. sprite_not_running");
});

test("a ticked commit that is no longer a candidate isn't dropped without a word", async () => {
  const { setup, cage } = empty();
  await toStart(setup);
  await setup.press("Start", (fields) => fields.append("commit", "a".repeat(40)));
  expect(setup.status).toBe(409);
  expect(setup.text).toContain("no longer among the candidates");
  expect(cage.log).toEqual([]);
});

test("an interrupted proof alongside a rejection leaves setup open to retry", async () => {
  const { setup, cage } = empty();
  const restore = cage.restore.bind(cage);
  let proofs = 0;
  cage.restore = async (checkpoint) => {
    if (checkpoint !== "built" && ++proofs === 1) throw new Error("Fly is still busy.");
    await restore(checkpoint);
  };
  await toStart(setup);
  await setup.press("Start");
  await setup.until("Setup stopped.");
  expect(setup.text).toContain("Fly is still busy.");
  expect(setup.text).toContain("Rejected. Its tests pass without the fix.");
  expect(setup.text).toContain("couldn't find out whether");
});
