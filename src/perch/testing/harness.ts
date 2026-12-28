import { afterEach, expect, setSystemTime } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CURRENT, type Arm } from "../arms.ts";
import type { Cage } from "../cage.ts";
import { startPerch, type Perch } from "../perch.ts";
import type { NightSchedule, Schedule } from "../schedule.ts";
import type { PageSharing } from "../sharing.ts";
import type { WrittenTask } from "../tasks.ts";
import { FakeCage, passing, type Script } from "./fake-cage.ts";
import { ANTHROPIC_MODELS, OPENROUTER_MODELS, OPENROUTER_UPSTREAMS } from "./models.ts";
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

/** What the Owner has connected in their dashboard. A test can change it while the Perch runs. */
type Connectors = {
  openrouter: boolean;
  /** A model provider's own connector. "failing" when it is connected and refuses to list its models. */
  anthropic: boolean | "failing";
  github: "connected" | "missing" | "restricted";
  /** "failing" when it is connected and answers with an error. */
  deepgram: "connected" | "missing" | "failing";
};

/** The platform's connector gateway, and what is behind it. The fake Deepgram's audio is the words it was given. */
function fakeGateway(connectors: Connectors, proposals: Proposals, repository?: Repository) {
  const hub = repository && fakeGitHub(repository);
  if (hub) cleanups.push(hub.remove);
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname, searchParams, origin } = new URL(request.url);
      if (pathname.startsWith("/github/") && hub) return hub.answer(pathname.slice("/github".length), searchParams);
      if (pathname === "/openrouter/v1/models") {
        // Asked the way Anthropic's API is, it lists its models the way that does, which leaves out the prices.
        const asAnthropic = request.headers.has("anthropic-version");
        return Response.json({ data: asAnthropic ? OPENROUTER_MODELS.map(({ id }) => ({ type: "model", id })) : OPENROUTER_MODELS });
      }
      const listed = pathname.match(/^\/openrouter\/v1\/models\/(.+)\/endpoints$/)?.[1];
      if (listed) return Response.json({ data: { id: listed, endpoints: OPENROUTER_UPSTREAMS[listed] ?? [] } });
      if (pathname === "/anthropic/v1/models") {
        if (connectors.anthropic === "failing") return Response.json({ type: "error" }, { status: 401 });
        if (!request.headers.get("anthropic-version")) return Response.json({ type: "error" }, { status: 400 });
        return Response.json({ data: ANTHROPIC_MODELS, has_more: false });
      }
      if (pathname === "/openrouter/v1/messages") {
        const { model, provider, messages } = (await request.json()) as any;
        proposals.asked.push(messages[0].content);
        if (JSON.stringify(provider) !== '{"only":["stepfun/fp8"],"allow_fallbacks":false}')
          return Response.json({ error: { message: "not pinned" } }, { status: 400 });
        const text = JSON.stringify(proposals.answers.shift());
        return Response.json({ model, provider: proposals.upstream ?? "StepFun", content: [{ type: "text", text }] });
      }
      if (pathname === "/deepgram/v1/speak") {
        if (connectors.deepgram === "failing") return Response.json({ err_msg: "out of credit" }, { status: 402 });
        if (!searchParams.get("model")) return Response.json({ err_msg: "no voice" }, { status: 400 });
        return new Response(((await request.json()) as { text: string }).text, { headers: { "content-type": "audio/mpeg" } });
      }
      const { openrouter, anthropic, github, deepgram } = connectors;
      const connected = [openrouter && "openrouter", anthropic && "anthropic", github === "connected" && "github", deepgram !== "missing" && "deepgram"].filter((name) => name !== false);
      return Response.json({
        connections: connected.map((provider) => ({
          provider,
          gateway_base_url: `${origin}/${provider}`,
          manage_url: `https://fly.test/connectors/${provider}`,
        })),
        restricted:
          github === "restricted"
            ? [{ provider: "github", manage_url: "https://fly.test/connectors/github", access_reason: "sprite is missing required labels: perch" }]
            : [],
        available: ["openrouter", "anthropic", "github", "deepgram"].map((provider) => ({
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

/** Whether the page is public, which only the Owner's Fly CLI can change. */
class FakeSharing implements PageSharing {
  isPublic = false;
  unreadable = false;

  async read() {
    if (this.unreadable) throw new Error("bridge_error");
    return { isPublic: this.isPublic, address: "https://http--canary-perch--default--ada.sprites.test", perch: "canary-perch", organisation: "ada" };
  }
}

export type Setup = {
  /** What the fake Cage does, unless another Cage is given. */
  script?: Script;
  cage?: Cage;
  records?: string;
  /** Whether OpenRouter is connected. */
  connected?: boolean;
  /** Whether Anthropic's own connector is. */
  anthropic?: Connectors["anthropic"];
  /** The repository GitHub has. */
  repository?: Repository;
  github?: Connectors["github"];
  deepgram?: Connectors["deepgram"];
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
  anthropic = false,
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
  const connectors: Connectors = { openrouter: connected, anthropic, github, deepgram };
  const schedule = new FakeSchedule({ time: "02:30", timeZone });
  const sharing = new FakeSharing();
  const perch = startPerch({
    cage: other ?? cage,
    bridge: fakeGateway(connectors, { answers: [...proposals], upstream, asked }, repository),
    records,
    checkpoint: "built",
    tasks,
    arms,
    nightlyBudget,
    timeZone,
    schedule,
    sharing,
    checkpointPerch: async () => void checkpoints.push(new Date().toISOString()),
    pagePort: 0,
    ownerPort: 0,
    pollMs: 1,
    waitSeconds,
  });
  cleanups.push(() => perch.stop());
  return { cage, perch, schedule, sharing, asked, checkpoints, connectors, browser: new Browser(perch), setup: new OwnersScreen(perch), trying: new OwnersScreen(perch) };
}

const OURS = /<ol class="troubles">.*?<\/ol>/s;

/** What the page shows, read the way a person would: squares, and what opens from them. */
class Browser {
  constructor(private perch: Perch) {}

  async home(at: "page" | "owner" = "page") {
    return (await fetch(this.perch[at])).text();
  }

  /** The first screen: what the canary is doing, its one sentence, and what is on the buttons under it. */
  async firstScreen(at: "page" | "owner" = "page") {
    const html = (await this.home(at)).match(/<header.*?<\/header>/s)?.[0] ?? "";
    return { canary: html.match(/aria-label="The canary is (\w+)"/)?.[1], text: readable(html.match(/<h1.*?<\/h1>/s)?.[0] ?? "").trim(), action: readable(html.match(/<div class="action">.*?<\/div>/s)?.[0] ?? "").trim(), html };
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
    const typed = [...form.matchAll(/<input[^>]* name="([^"]+)"[^>]* value="([^"]*)"/g)].map(([, name, value]) => [name!, value!]);
    const chosen = [...form.matchAll(/<select name="([^"]+)".*?<option value="([^"]*)" selected>/gs)].map(([, name, value]) => [name!, value!]);
    return Object.fromEntries([...typed, ...chosen]);
  }

  /** What the Owner's settings for the drill are now. */
  async drillSettings() {
    return this.form("/drill-settings");
  }

  /** Presses "Make the model worse", and gives where that leads. */
  async pressDrill(at: "page" | "owner") {
    if (!(await this.home(at)).includes('action="/drill"')) throw new Error("there is no button for the drill");
    return this.askForDrill(at);
  }

  /** Asks for a drill whether or not there is a button for it. */
  async askForDrill(at: "page" | "owner") {
    const headers = { "sec-fetch-site": "same-origin" };
    const response = await fetch(new URL("/drill", this.perch[at]), { method: "POST", headers });
    return { status: response.status, address: response.url, text: readable(await response.text()) };
  }

  /** What somebody watching a drill, or a replay of one, sees at this moment. */
  async watch(address: string) {
    const html = (await (await fetch(address)).text()).match(/<header.*?<\/header>/s)?.[0] ?? "";
    return {
      canary: html.match(/aria-label="The canary is (\w+)"/)?.[1],
      squares: [...html.matchAll(/<(?:a|span) class="run (\w+)"/g)].map(([, state]) => state!),
      hrefs: [...html.matchAll(/<a class="run \w+" href="([^"]+)"/g)].map(([, href]) => href!),
      live: /<header[^>]* class="drill live"/.test(html),
      text: readable(html).trim(),
    };
  }

  /** Waits until a drill has ended, and gives what is then to be seen of it. */
  async drillOver(address: string) {
    for (let i = 0; i < 1000; i++) {
      const seen = await this.watch(address);
      if (!seen.live) return seen;
      await Bun.sleep(2);
    }
    throw new Error("the drill never ended");
  }

  async budget() {
    return (await this.form("/budget")).budget;
  }

  async runTime() {
    return (await this.form("/run-time")).time;
  }

  /** What the Owner reads about who can see the page, and the command that changes it. */
  async sharing() {
    const html = (await this.home("owner")).match(/<div id="sharing">.*?<\/section>/s)?.[0] ?? "";
    return { text: readable(html).trim(), command: readable(html.match(/<code[^>]*>(.*?)<\/code>/s)?.[1] ?? "") };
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
    const form = (await this.home("owner")).match(/<form action="(\/candidates)"[^>]*>.*?<input name="([^"]+)"/s);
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
  async open(href: string, at: "page" | "owner" = "page") {
    const response = await fetch(new URL(href, this.perch[at]));
    const html = await response.text();
    return { status: response.status, html, text: readable(html) };
  }
}

type Button = { text: string; name: string | null; value: string; method: string | null };
type Form = { action: string; method: string; fields: URLSearchParams; buttons: Button[] };

/** Setup, or Try a model, in the Owner's browser, which keeps where it is and counts what is pressed. */
class OwnersScreen {
  clicks = 0;
  status = 0;
  html = "";

  constructor(private perch: Perch) {}

  get text() {
    return readable(this.html);
  }

  /** The steps that can be seen, by their headings. */
  get steps() {
    return [...this.html.matchAll(/<h2>(\d\. .*?)<\/h2>/g)].map(([, heading]) => heading!);
  }

  /** What is written under one of the steps. */
  step(id: "connect" | "repository" | "candidates" | "start") {
    return readable(this.html.match(new RegExp(`<section id="${id}".*?</section>`, "s"))?.[0] ?? "").trim();
  }

  /** The commits listed, each with whether it is ticked and what is written beside it. */
  get candidates() {
    return [...this.html.matchAll(/<li class="candidate.*?<\/li>/gs)].map(([item]) => ({
      sha: item.match(/ value="(\w+)"/)?.[1] ?? "",
      ticked: / checked/.test(item),
      text: readable(item).trim(),
    }));
  }

  /** What there is to choose from, by the names in a list or beside the buttons. */
  choices(name: string) {
    const list = this.html.match(new RegExp(`<select name="${name}".*?</select>`, "s"))?.[0] ?? "";
    const beside = this.html.matchAll(new RegExp(`<input type="radio" name="${name}"[^>]*>(.*?)</label>`, "gs"));
    return [...list.matchAll(/<option[^>]*>(.*?)<\/option>/gs), ...beside].map(([, text]) => readable(text!).trim());
  }

  async open(path = "/setup") {
    return this.show(await fetch(new URL(path, this.perch.owner)));
  }

  /** Presses a button, with the form around it as it is or as `change` leaves it. */
  async press(text: string, change: (fields: URLSearchParams) => void = () => {}) {
    const forms = await formsIn(this.html);
    const form = forms.find(({ buttons }) => buttons.some((button) => button.text === text));
    if (!form) throw new Error(`there is no button "${text}" in: ${this.text}`);
    const button = form.buttons.find((one) => one.text === text)!;
    if (button.name) form.fields.append(button.name, button.value);
    change(form.fields);
    this.clicks++;
    const url = new URL(form.action, this.perch.owner);
    if ((button.method ?? form.method) === "post")
      return this.show(await fetch(url, { method: "POST", body: form.fields, headers: { "sec-fetch-site": "same-origin" } }));
    url.search = form.fields.toString();
    return this.show(await fetch(url));
  }

  /** Watches the screen until something is written on it, and gives everything it said on the way. */
  async until(wanted: string) {
    const seen: string[] = [];
    for (let i = 0; i < 2000; i++) {
      await this.open();
      if (seen.at(-1) !== this.text) seen.push(this.text);
      if (this.text.includes(wanted)) return seen;
      await Bun.sleep(10);
    }
    throw new Error(`"${wanted}" never came; the screen says: ${this.text}`);
  }

  private async show(response: Response) {
    this.status = response.status;
    this.html = await response.text();
  }
}

/** The forms of a page, filled in as a browser has them before anyone types. */
async function formsIn(page: string) {
  const forms: Form[] = [];
  let select = "";
  const reader = new HTMLRewriter()
    .on("form", {
      element: (form) =>
        void forms.push({ action: form.getAttribute("action")!, method: form.getAttribute("method") ?? "get", fields: new URLSearchParams(), buttons: [] }),
    })
    .on("form input", {
      element(input) {
        if (["checkbox", "radio"].includes(input.getAttribute("type") ?? "") && !input.hasAttribute("checked")) return;
        forms.at(-1)!.fields.append(input.getAttribute("name")!, input.getAttribute("value") ?? "");
      },
    })
    .on("form select", { element: (element) => void (select = element.getAttribute("name")!) })
    .on("form option", {
      element(option) {
        const { fields } = forms.at(-1)!;
        if (!fields.has(select) || option.hasAttribute("selected")) fields.set(select, option.getAttribute("value")!);
      },
    })
    .on("form button", {
      element: (button) =>
        void forms.at(-1)!.buttons.push({
          text: "",
          name: button.getAttribute("name"),
          value: button.getAttribute("value") ?? "",
          method: button.getAttribute("formmethod"),
        }),
      text: (chunk) => void (forms.at(-1)!.buttons.at(-1)!.text += chunk.text),
    });
  await reader.transform(new Response(page)).text();
  return forms;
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
