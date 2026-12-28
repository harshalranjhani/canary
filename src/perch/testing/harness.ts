import { afterEach, expect, setSystemTime } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CURRENT, type Arm } from "../arms.ts";
import type { Cage } from "../cage.ts";
import { startPerch, type Perch } from "../perch.ts";
import type { NightSchedule, Schedule } from "../schedule.ts";
import type { WrittenTask } from "../tasks.ts";
import { FakeCage, passing, type Script } from "./fake-cage.ts";
import { fakeGitHub, type Repository } from "./repository.ts";

export const GREET: WrittenTask = {
  id: "greet-by-name",
  title: "Greet by name",
  request: "greet() should take a name & say hello to it",
  start: { "greet.ts": 'export const greet = () => "hello";\n', "farewell.test.ts": "// passes\n" },
  tests: { "greet.test.ts": "// the commit's own test\n" },
  testCommand: "bun test",
  targetTests: ["./greet.test.ts"],
  passedBefore: ["./farewell.test.ts"],
};

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  setSystemTime();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** Does something once the test has ended; what was set up last goes first. */
export function afterTest(cleanup: () => unknown) {
  cleanups.push(cleanup);
}

export function tempRecords() {
  const dir = mkdtempSync(join(tmpdir(), "canary-test-"));
  cleanups.push(() => rmSync(dir, { recursive: true }));
  return join(dir, "records.sqlite");
}

/** What Canary's own agent answers, in order, and which upstream answers for it. */
type Proposals = { answers: object[]; upstream?: string; asked: string[] };

type Connected = {
  openrouter: boolean;
  proposals: Proposals;
  repository?: Repository;
  github: "connected" | "missing" | "restricted";
  /** "failing" when it is connected and answers with an error. */
  deepgram: "connected" | "missing" | "failing";
};

/** The platform's connector gateway, and what is behind it. The fake Deepgram's audio is the words it was given. */
function fakeGateway({ openrouter, proposals, repository, github, deepgram }: Connected) {
  const hub = repository && fakeGitHub(repository);
  if (hub) cleanups.push(hub.remove);
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname, searchParams, origin } = new URL(request.url);
      if (pathname.startsWith("/github/") && hub) return hub.answer(pathname.slice("/github".length), searchParams);
      if (pathname === "/openrouter/v1/messages") {
        const { model, provider, messages } = (await request.json()) as any;
        proposals.asked.push(messages[0].content);
        if (JSON.stringify(provider) !== '{"only":["stepfun/fp8"],"allow_fallbacks":false}')
          return Response.json({ error: { message: "not pinned" } }, { status: 400 });
        const text = JSON.stringify(proposals.answers.shift());
        return Response.json({ model, provider: proposals.upstream ?? "StepFun", content: [{ type: "text", text }] });
      }
      if (pathname === "/deepgram/v1/speak") {
        if (deepgram === "failing") return Response.json({ err_msg: "out of credit" }, { status: 402 });
        if (!searchParams.get("model")) return Response.json({ err_msg: "no voice" }, { status: 400 });
        return new Response(((await request.json()) as { text: string }).text, { headers: { "content-type": "audio/mpeg" } });
      }
      const connections = [
        openrouter && { provider: "openrouter", gateway_base_url: `${origin}/openrouter` },
        github === "connected" && { provider: "github", gateway_base_url: `${origin}/github` },
        deepgram !== "missing" && { provider: "deepgram", gateway_base_url: `${origin}/deepgram` },
      ];
      return Response.json({
        connections: connections.filter(Boolean),
        restricted:
          github === "restricted"
            ? [{ provider: "github", manage_url: "https://fly.test/connectors/github", access_reason: "sprite is missing required labels: perch" }]
            : [],
        available: ["openrouter", "github", "deepgram"].map((provider) => ({
          provider,
          setup_url: `https://fly.test/connectors/new?type=${provider}`,
        })),
      });
    },
  });
  cleanups.push(() => server.stop(true));
  return server.url.origin;
}

/** The schedule a Perch keeps on the platform, which the Owner's machine made. */
class FakeSchedule implements NightSchedule {
  /** What the platform says when it refuses a change. */
  refuse: string | null = null;
  unreadable = false;

  constructor(public now: Schedule | null) {}

  async read() {
    if (this.unreadable) throw new Error("bridge_error");
    return this.now;
  }

  async setTime(time: string) {
    if (this.refuse) throw new Error(this.refuse);
    this.now = { ...this.now!, time };
  }
}

export type Setup = {
  /** What the fake Cage does, unless another Cage is given. */
  script?: Script;
  cage?: Cage;
  records?: string;
  /** Whether OpenRouter is connected. */
  connected?: boolean;
  /** The repository GitHub has. */
  repository?: Repository;
  github?: Connected["github"];
  deepgram?: Connected["deepgram"];
  /** What Canary's own agent answers, one for each time it is asked. */
  proposals?: object[];
  /** The upstream that answers Canary's own agent. */
  upstream?: string;
  tasks?: WrittenTask[];
  arms?: Arm[];
  nightlyBudget?: number;
  /** Where the Owner is. */
  timeZone?: string;
  waitSeconds?: number;
};

export function perchWith({
  script = passing(),
  cage: other,
  records = tempRecords(),
  connected = true,
  repository,
  github = "connected",
  deepgram = "missing",
  proposals = [],
  upstream,
  tasks = [GREET],
  arms = [CURRENT],
  nightlyBudget = 5,
  timeZone = "UTC",
  waitSeconds,
}: Setup) {
  const asked: string[] = [];
  /** When the Perch itself was checkpointed. */
  const checkpoints: string[] = [];
  const cage = new FakeCage(script);
  const schedule = new FakeSchedule({ time: "02:30", timeZone });
  const perch = startPerch({
    cage: other ?? cage,
    bridge: fakeGateway({ openrouter: connected, proposals: { answers: [...proposals], upstream, asked }, repository, github, deepgram }),
    records,
    checkpoint: "built",
    tasks,
    arms,
    nightlyBudget,
    timeZone,
    schedule,
    checkpointPerch: async () => void checkpoints.push(new Date().toISOString()),
    pagePort: 0,
    ownerPort: 0,
    pollMs: 1,
    waitSeconds,
  });
  cleanups.push(() => perch.stop());
  return { cage, perch, schedule, asked, checkpoints, browser: new Browser(perch) };
}

const OURS = /<ol class="troubles">.*?<\/ol>/s;

/** What the page shows, read the way a person would: squares, and what opens from them. */
class Browser {
  constructor(private perch: Perch) {}

  async home(at: "page" | "owner" = "page") {
    return (await fetch(this.perch[at])).text();
  }

  /** The first screen: what the canary is doing, and every word there is to read. */
  async firstScreen(at: "page" | "owner" = "page") {
    const html = (await this.home(at)).match(/<header.*?<\/header>/s)?.[0] ?? "";
    return { canary: html.match(/aria-label="The canary is (\w+)"/)?.[1], text: readable(html).trim(), html };
  }

  /** Where a press on the canary leads, or null when there is nothing to press. */
  async songLink(at: "page" | "owner" = "page") {
    return (await this.firstScreen(at)).html.match(/<a [^>]*href="(\/songs\/\d+)"[^>]*>\s*<svg class="canary"/)?.[1] ?? null;
  }

  /** Presses the canary, and gives the words that are sung. */
  async song(at: "page" | "owner" = "page") {
    const link = await this.songLink(at);
    return link && (await fetch(new URL(link, this.perch[at]))).text();
  }

  /** What the page says under one of its headings. */
  async section(id: "evidence" | "compared" | "how", at: "page" | "owner" = "page") {
    const html = (await this.home(at)).match(new RegExp(`<section id="${id}">.*?</section>`, "s"))?.[0] ?? "";
    return { html, text: readable(html) };
  }

  /** Every row of every table in a section, as the text of its cells. A square reads as its state. */
  async rows(id: "evidence" | "compared" | "how") {
    const { html } = await this.section(id);
    return [...html.matchAll(/<tr.*?<\/tr>/gs)].map(([row]) =>
      [...row.matchAll(/<t([hd])\b.*?<\/t\1>/gs)].map(([cell]) => readable(cell.replace(/<(a|span) class="run (\w+)"/g, "$2<$1")).trim()),
    );
  }

  /** Presses "Run now" on the Owner's copy of the page. */
  async askForRun() {
    return this.press("/runs");
  }

  /** Fills in one of the forms on the Owner's copy of the page, as their browser would, and sends it. */
  async press(action: string, filledIn: Record<string, string> = {}) {
    const fields = new URLSearchParams(await this.form(action));
    for (const [name, value] of Object.entries(filledIn)) {
      if (!fields.has(name)) throw new Error(`the form for ${action} has no ${name}`);
      fields.set(name, value);
    }
    return fetch(new URL(action, this.perch.owner), { method: "POST", body: fields, headers: { "sec-fetch-site": "same-origin" } });
  }

  /** The fields of a form on the Owner's copy of the page, as they are before anyone types. */
  private async form(action: string): Promise<Record<string, string>> {
    const form = (await this.home("owner")).match(new RegExp(`<form method="post" action="${action}".*?</form>`, "s"))?.[0];
    if (!form) throw new Error(`the Owner has no form for ${action}`);
    return Object.fromEntries([...form.matchAll(/<input[^>]* name="([^"]+)"[^>]* value="([^"]*)"/g)].map(([, name, value]) => [name!, value!]));
  }

  async budget() {
    return (await this.form("/budget")).budget;
  }

  async runTime() {
    return (await this.form("/run-time")).time;
  }

  /** Asks for a Night, as the schedule does. */
  async askForNight() {
    return fetch(new URL("/nights", this.perch.owner), { method: "POST", redirect: "manual" });
  }

  /** Has a Night happen on a date, and waits for its end. */
  async nightOn(date: string) {
    setSystemTime(new Date(`${date}T02:30:00Z`));
    expect((await this.askForNight()).status).toBe(303);
    return this.nightOver();
  }

  /** Waits until no Night is under way, and gives what the page says of the last one. */
  async nightOver() {
    for (let i = 0; i < 1000; i++) {
      const said = await this.lastNight();
      if (!said.includes("Under way")) return said;
      await Bun.sleep(2);
    }
    throw new Error("the Night never ended");
  }

  async lastNight() {
    return readable((await this.home()).match(/<p id="last-night".*?<\/p>/s)?.[0] ?? "").trim();
  }

  /** Has the Owner press "Run now" on a date, and waits for the Runs to end. */
  async runOn(date: string) {
    setSystemTime(new Date(`${date}T02:30:00Z`));
    await this.askForRun();
    await this.settled();
  }

  /** Asks, from the Owner's copy of the page, which commits of a repository would make good Tasks. */
  async askForCandidates(repository: string) {
    const form = (await this.home("owner")).match(/<form action="([^"]+)"[^>]*>.*?<input name="([^"]+)"/s);
    if (!form) throw new Error("the Owner has nowhere to name a repository");
    const response = await fetch(new URL(`${form[1]}?${new URLSearchParams({ [form[2]!]: repository })}`, this.perch.owner));
    const html = await response.text();
    const list = (name: string) =>
      [...(html.match(new RegExp(`<h2>${name}</h2>(.*?)</ol>`, "s"))?.[1] ?? "").matchAll(/<li>(.*?)<\/li>/gs)].map(
        ([, item]) => readable(item!).trim(),
      );
    return { status: response.status, html, text: readable(html), best: list("The best"), others: list("The others") };
  }

  /** Finds a commit by its title among a repository's candidates and asks for it to be made a Task. */
  async askForTask(repository: string, title: string) {
    const { html } = await this.askForCandidates(repository);
    const item = [...html.matchAll(/<li>.*?<\/li>/gs)].map(([text]) => text).find((text) => readable(text).includes(title));
    const form = item?.match(/<form method="post" action="(\/tasks)".*?<\/form>/s);
    if (!form) throw new Error(`"${title}" can't be made a Task`);
    const fields = [...form[0].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]+)"/g)].map(([, name, value]) => [name!, value!]);
    return fetch(new URL(form[1]!, this.perch.owner), { method: "POST", body: new URLSearchParams(fields) });
  }

  /** Waits until no Task is being proven, and gives what the Owner then reads about the Tasks made from commits. */
  async proven() {
    for (let i = 0; i < 1000; i++) {
      const section = (await this.home("owner")).match(/<section id="tasks">.*?<\/section>/s)?.[0] ?? "";
      const text = readable(section);
      if (section.includes("<h3>") && !text.includes(": being proven")) return text;
      await Bun.sleep(20);
    }
    throw new Error("the proof never finished");
  }

  /** Asks, from the Owner's copy of the page, for the Cage to be built for a repository. */
  async askForBuild(repository: string) {
    const form = (await this.home("owner")).match(/<form method="post" action="(\/repositories)".*?<input name="([^"]+)"/s);
    if (!form) throw new Error("the Owner has nowhere to name a repository");
    return fetch(new URL(form[1]!, this.perch.owner), { method: "POST", body: new URLSearchParams({ [form[2]!]: repository }) });
  }

  /** Waits until no Cage is being built, and gives what the Owner then reads about the repositories. */
  async built() {
    for (let i = 0; i < 1000; i++) {
      const section = (await this.home("owner")).match(/<section id="repositories">.*?<\/section>/s)?.[0] ?? "";
      const text = readable(section);
      if (section.includes("<h3>") && !text.includes(": building")) return text;
      await Bun.sleep(5);
    }
    throw new Error("the build never finished");
  }

  async canaryYml(repository: string) {
    return (await fetch(new URL(`/repositories/${repository}/canary.yml`, this.perch.owner))).text();
  }

  /** Every square on the page, or only those of the grid or of Canary's own trouble. */
  async squares(where?: "grid" | "ours") {
    const page = await this.home();
    const html = where === "grid" ? page.replace(OURS, "") : where === "ours" ? (page.match(OURS)?.[0] ?? "") : page;
    return [...html.matchAll(/<a class="run ([a-z]+)" href="([^"]+)"/g)].map(([, state, href]) => ({
      state: state!,
      href: href!,
    }));
  }

  /** What the page says went wrong on Canary's own side. */
  async ownTroubles() {
    return readable((await this.home()).match(OURS)?.[0] ?? "");
  }

  async passRate() {
    return readable(await this.home()).match(/\d+ of \d+ runs? passed/)?.[0] ?? "";
  }

  /** Waits until no Night is under way, and gives every square there is. */
  async settled() {
    await this.nightOver();
    for (let i = 0; i < 500; i++) {
      const squares = await this.squares();
      if (squares.length && squares.every((s) => s.state !== "running")) return squares;
      await Bun.sleep(2);
    }
    throw new Error("the Run never finished");
  }

  /** Opens a square; the text is what a reader sees, with tags gone and entities decoded. */
  async open(href: string) {
    const response = await fetch(new URL(href, this.perch.page));
    const html = await response.text();
    return { status: response.status, html, text: readable(html) };
  }
}

export function readable(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ");
}
