import { expect, test } from "bun:test";
import { CURRENT, type Arm } from "./arms.ts";
import { passing, type Script } from "./testing/fake-cage.ts";
import { GREET, perchWith, readable } from "./testing/harness.ts";

const PREVIOUS: Arm = { ...CURRENT, id: "previous", model: "deepseek/deepseek-v4.1-flash-1017" };
const CURRENT_NAMED = "Claude Code 2.1.286 · deepseek-v4.1-flash-1214 · via OpenRouter (StepFun)";
const PREVIOUS_NAMED = "Claude Code 2.1.286 · deepseek-v4.1-flash-1017 · via OpenRouter (StepFun)";
const WAVE = { ...GREET, id: "wave", title: "Wave as well" };

const failing = (): Script => ({ ...passing(), check: { outputs: { "target-exit": "1", "before-exit": "0" } } });
const ours = (): Script => ({ refuseRestore: "sprite_not_running" });
const december = (day: number) => `2026-12-${day}`;

test("with no Runs the canary is Asleep, and says so in one sentence", async () => {
  const { browser } = perchWith({});
  const { canary, text } = await browser.firstScreen();
  expect(canary).toBe("Asleep");
  expect(text).toBe("No runs to judge yet");
});

test("the canary is Singing while the Nights match the Baseline, and Quiet once they don't", async () => {
  const { browser, cage } = perchWith({});
  for (let day = 10; day <= 17; day++) await browser.runOn(december(day));
  expect(await browser.firstScreen()).toMatchObject({ canary: "Singing", text: "No change in 1 night across 1 task" });

  cage.script = failing();
  for (let day = 18; day <= 20; day++) await browser.runOn(december(day));
  const { canary, text } = await browser.firstScreen();
  expect(canary).toBe("Quiet");
  expect(text).toStartWith("Quiet since 20 Dec: the pass rate fell from 100% to 25%");
});

test("the first screen has the drill once there are Runs, beside the Owner's way to setup or a Visitor's way to a Canary", async () => {
  const { browser } = perchWith({});
  const toPress = async (at: "page" | "owner") => {
    const { html } = await browser.firstScreen(at);
    expect(html).toContain("<svg");
    return [...html.matchAll(/<(a|button|input|select|h2)\b.*?<\/\1>/gs)].map(([thing]) => readable(thing).trim());
  };
  expect(await toPress("owner")).toEqual(["Set up your Canary"]);
  expect(await toPress("page")).toEqual(["Get your own Canary"]);
  await browser.runOn(december(28));
  expect(await toPress("owner")).toEqual(["Make the model worse", "Set up your Canary"]);
  expect(await toPress("page")).toEqual(["Get your own Canary"]);
  await browser.press("/drill-settings", { visitors: "yes" });
  expect(await toPress("page")).toEqual(["Make the model worse", "Get your own Canary"]);
});

test("a Visitor's button opens a panel with the command that installs a Canary, and one that copies it", async () => {
  const { browser } = perchWith({});
  const page = await browser.home();
  const opens = (await browser.firstScreen()).html.match(/<button[^>]* popovertarget="([^"]+)"/)?.[1];
  const panel = page.match(new RegExp(`<div id="${opens}" popover.*?</div>`, "s"))?.[0] ?? "";
  const command = readable(panel.match(/<code.*?<\/code>/s)?.[0] ?? "").trim();
  expect(command).toBe("curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh");
  expect(panel).toMatch(/<button[^>]*>Copy<\/button>/);
  expect(await browser.home("owner")).not.toContain("install.sh");
});

test("the grid has a row for each Task and a column for each Night, with a square per Run", async () => {
  const { browser, cage } = perchWith({ tasks: [GREET, WAVE] });
  await browser.runOn(december(28));
  // Greet by name fails in both of the next day's Nights; Wave as well is lost to Canary's own trouble.
  cage.scriptFor = (run) => (run < 2 ? undefined : run % 2 === 0 ? failing() : ours());
  await browser.runOn(december(29));
  await browser.runOn(december(29));
  cage.scriptFor = (run) => (run % 2 === 0 ? ours() : failing());
  await browser.runOn(december(30));

  const rows = await browser.rows("evidence");
  expect(rows).toContainEqual(["Night", "28 Dec", "29 Dec", "30 Dec"]);
  expect(rows).toContainEqual(["Greet by name", "passed", "failed failed", ""]);
  expect(rows).toContainEqual(["Wave as well", "passed", "", "failed"]);
  expect(rows).toContainEqual(["Pass rate", "100%", "0%", "0%"]);
});

test("a Run that was Canary's own trouble is in neither the grid nor any figure", async () => {
  const { browser, cage } = perchWith({});
  await browser.runOn(december(28));
  cage.script = ours();
  await browser.runOn(december(29));
  const rows = await browser.rows("evidence");
  expect(rows).toContainEqual(["Greet by name", "passed", ""]);
  expect(rows).toContainEqual(["Pass rate", "100%", ""]);
  expect((await browser.section("compared")).text).toContain("1 of 1 run passed");
  expect(await browser.ownTroubles()).toContain("sprite_not_running");
});

test("each agent has its own chart, with its Baseline as a band once the first seven Nights are in", async () => {
  const { browser, cage } = perchWith({ arms: [CURRENT, PREVIOUS] });
  cage.scriptFor = (run) => (run % 2 === 1 && run < 13 ? ours() : undefined);
  for (let day = 10; day <= 16; day++) await browser.runOn(december(day));
  const { html, text } = await browser.section("evidence");
  const [current, previous] = html.split("<figure").slice(1).map((figure: string) => ({ html: figure, text: readable(figure) }));
  expect(current!.text).toContain(CURRENT_NAMED);
  expect(current!.text).toContain("Baseline 100%");
  expect(current!.html).toContain('class="band"');
  expect(previous!.text).toContain(PREVIOUS_NAMED);
  expect(previous!.text).toContain("No baseline yet");
  expect(previous!.html).not.toContain('class="band"');
  expect(text).toContain("10 points either side");
});

test("Compared shows each agent's pass rate, median time and median cost, with its Door", async () => {
  const { browser, cage } = perchWith({ arms: [CURRENT, PREVIOUS] });
  const took = (seconds: string, script: Script) => {
    script.agent!.outputs!.seconds = seconds;
    return script;
  };
  // Every Run of the second agent's is lost to Canary's own trouble.
  cage.scriptFor = (run) => (run % 2 === 1 ? ours() : undefined);
  cage.script = took("4", passing());
  await browser.runOn(december(28));
  cage.script = took("10", passing());
  await browser.runOn(december(28));
  cage.script = took("90", failing());
  await browser.runOn(december(28));

  const rows = await browser.rows("compared");
  expect(rows).toContainEqual([CURRENT_NAMED, "67% 2 of 3 runs passed", "10.0 s", "$0.00135"]);
  expect(rows).toContainEqual([PREVIOUS_NAMED, "No runs yet", "", ""]);
});

test("the page ends with what is measured, through which Door, what it may cost and how long a change takes to confirm", async () => {
  const { browser } = perchWith({ tasks: [GREET, WAVE], nightlyBudget: 0.4 });
  const { text } = await browser.section("how");
  expect(text).toContain("no test that passed before now fails");
  expect(text).toContain("OpenRouter, pinned to StepFun");
  expect(text).toContain("$0.40");
  expect(text).toContain("40 nights");
  expect(text).toContain("more than the 7 nights being compared");
  expect(text).toContain("The tasks here were written by hand");
  expect(await browser.rows("how")).toContainEqual(["Model keys that the measured agent can't read", "Connectors: the key never enters the Sprite"]);
});

test('the word "arm" is nowhere on the page, nor in an opened Run', async () => {
  const { browser } = perchWith({ arms: [CURRENT, PREVIOUS] });
  await browser.askForRun();
  const [square] = await browser.settled();
  const seen = [readable(await browser.home()), readable(await browser.home("owner")), (await browser.open(square!.href)).text];
  for (const text of seen) expect(text).not.toMatch(/\barms?\b/i);
});

test("the page asks for nothing from anywhere but the Perch", async () => {
  const { browser } = perchWith({});
  const { html } = await browser.open("/");
  const sources = [...html.matchAll(/<(?:link|script|img)[^>]*(?:href|src)="([^"]+)"/g)].map(([, source]) => source!);
  expect(sources.length).toBeGreaterThan(0);
  for (const source of sources) {
    expect(source).toStartWith("/");
    expect((await browser.open(source)).status).toBe(200);
  }
});

/** The light values of the page's colours, read from its stylesheet. */
async function lightColours() {
  const css = await Bun.file(new URL("../page/style.css", import.meta.url)).text();
  const root = css.match(/:root \{([^}]*)\}/)?.[1] ?? "";
  const colours: Record<string, string> = {};
  for (const [, name, value] of root.matchAll(/--([a-z-]+):\s*light-dark\((#[0-9a-f]{6}),/gi)) colours[name] = value;
  for (const [, name, value] of root.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)) colours[name] = value;
  return colours;
}

/** WCAG contrast ratio between two #rrggbb colours. */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("the page's text is readable on its backgrounds, in its light colours", async () => {
  const c = await lightColours();
  expect(contrast(c.ink, c.paper)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.faint, c.paper)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.faint, c.band)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c["canary-ink"], c.canary)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c["canary-ink"], c["canary-hover"])).toBeGreaterThanOrEqual(4.5);
});
