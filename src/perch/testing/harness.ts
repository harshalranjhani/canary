import { afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startPerch, type Perch } from "../perch.ts";
import type { Task } from "../tasks.ts";
import { FakeCage, type Script } from "./fake-cage.ts";

export const GREET: Task = {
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
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

export function tempRecords() {
  const dir = mkdtempSync(join(tmpdir(), "canary-test-"));
  cleanups.push(() => rmSync(dir, { recursive: true }));
  return join(dir, "records.sqlite");
}

/** The platform's connector gateway, with OpenRouter connected or not. */
function fakeGateway(connected: boolean) {
  const server = Bun.serve({
    port: 0,
    fetch: () =>
      Response.json({
        connections: connected
          ? [{ provider: "openrouter", gateway_base_url: "http://gateway.test/openrouter/abc" }]
          : [],
        restricted: [],
        available: [{ provider: "openrouter", setup_url: "https://fly.test/connectors/new?type=openrouter" }],
      }),
  });
  cleanups.push(() => server.stop(true));
  return server.url.origin;
}

export type Setup = { script: Script; records?: string; connected?: boolean; waitSeconds?: number };

export function perchWith({ script, records = tempRecords(), connected = true, waitSeconds }: Setup) {
  const cage = new FakeCage(script);
  const perch = startPerch({
    cage,
    bridge: fakeGateway(connected),
    records,
    checkpoint: "built",
    tasks: [GREET],
    pagePort: 0,
    ownerPort: 0,
    pollMs: 1,
    waitSeconds,
  });
  cleanups.push(() => perch.stop());
  return { cage, perch, browser: new Browser(perch) };
}

/** What the page shows, read the way a person would: squares, and what opens from them. */
class Browser {
  constructor(private perch: Perch) {}

  async home(at: "page" | "owner" = "page") {
    return (await fetch(this.perch[at])).text();
  }

  /** Presses "Run now" on the Owner's copy of the page. */
  async askForRun() {
    const html = await this.home("owner");
    const form = html.match(/<form[^>]*action="([^"]+)"[^>]*>(.*?)<\/form>/s);
    if (!form) throw new Error("the Owner has nothing to press");
    const fields = new URLSearchParams();
    for (const [, name, value] of form[2]!.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]+)"/g))
      fields.append(name!, value!);
    return fetch(new URL(form[1]!, this.perch.owner), { method: "POST", body: fields });
  }

  async squares() {
    const html = await this.home();
    return [...html.matchAll(/<a class="run ([a-z]+)" href="([^"]+)"/g)].map(([, state, href]) => ({
      state: state!,
      href: href!,
    }));
  }

  /** Waits until no square is still running, as page.js does. */
  async settled() {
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
    return { html, text: readable(html) };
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
