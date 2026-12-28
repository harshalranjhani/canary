import { expect, setSystemTime, test } from "bun:test";
import { CHEAPEST, CURRENT, PREVIOUS } from "./arms.ts";
import { passing, stream, type Script } from "./testing/fake-cage.ts";
import { GREET, perchWith, tempRecords } from "./testing/harness.ts";

const WAVE = { ...GREET, id: "wave", title: "Wave as well" };
const failing = (): Script => ({ ...passing(), check: { outputs: { "target-exit": "1", "before-exit": "0" } } });
const ours = (): Script => ({ refuseRestore: "sprite_not_running" });

test("after a Night, pressing the canary plays a Song that says the page's sentence and the Night's figures", async () => {
  const { browser } = perchWith({ deepgram: "connected", tasks: [GREET, WAVE] });
  expect(await browser.songLink()).toBeNull();
  await browser.nightOn("2026-12-10");
  const { text } = await browser.firstScreen();
  expect(text).toBe("No verdict yet: 1 of the first 7 nights is in, and later nights are compared with those");
  for (const at of ["page", "owner"] as const) expect(await browser.song(at)).toBe(`${text}. On the night of 10 Dec, 2 of 2 runs passed.`);
});

test("each agent's figures are sung, and what they all share is said only once", async () => {
  const { browser, cage } = perchWith({ deepgram: "connected", tasks: [GREET, WAVE], arms: [CURRENT, PREVIOUS, CHEAPEST] });
  const fromPrimaLabs: Script = { agent: { outputs: { ...passing().agent!.outputs, stream: stream([{ provider: "PrimaLabs" }]) } }, check: passing().check };
  cage.scriptFor = (run) => [passing(), failing(), fromPrimaLabs, passing(), passing(), ours()][run];
  await browser.nightOn("2026-12-10");
  expect(await browser.song()).toEndWith(
    "On the night of 10 Dec, deepseek 4.1 flash 1214 via OpenRouter from StepFun passed 2 of 2 runs, 1017 from StepFun passed 1 of 2, and 1214 from PrimaLabs passed 1 of 1. 1 run was not counted.",
  );
});

test("the figures are those of the page's column, also when the Owner had runs made that day, and leave out an agent with none", async () => {
  const { browser, cage } = perchWith({ deepgram: "connected", arms: [CURRENT, PREVIOUS] });
  cage.scriptFor = (run) => (run % 2 === 1 ? ours() : undefined);
  await browser.nightOn("2026-12-10");
  await browser.runOn("2026-12-10");
  expect(await browser.rows("evidence")).toContainEqual(["Greet by name", "passed passed"]);
  expect(await browser.song()).toEndWith("deepseek 4.1 flash 1214 via OpenRouter from StepFun passed 2 of 2 runs. 2 runs were not counted.");
});

test("a Quiet canary's Song tells of the drop as the page does", async () => {
  const { browser, cage } = perchWith({ deepgram: "connected", tasks: [GREET, WAVE], arms: [CURRENT, PREVIOUS] });
  for (let day = 10; day <= 16; day++) await browser.nightOn(`2026-12-${day}`);
  cage.script = failing();
  for (let day = 17; day <= 18; day++) await browser.nightOn(`2026-12-${day}`);
  expect((await browser.firstScreen()).canary).toBe("Quiet");
  const song = await browser.song();
  expect(song).toStartWith("Quiet since 17 Dec: the pass rate of deepseek 4.1 flash 1214 via OpenRouter from StepFun fell from 100% to 0%; ");
  expect(song).toEndWith(" On the night of 18 Dec, 1214 passed 0 of 2 runs, and 1017 passed 0 of 2.");
});

test("a Night that could make no Run still has a Song, which says so", async () => {
  const { browser } = perchWith({ deepgram: "connected", connected: false });
  await browser.nightOn("2026-12-10");
  expect(await browser.song()).toBe("No runs to judge yet. On the night of 10 Dec, no run was counted. The night was not complete.");
});

test("without Deepgram, or when it fails, the Night ends as ever and the canary shows no sign of a Song", async () => {
  for (const deepgram of ["missing", "failing"] as const) {
    const { browser, checkpoints } = perchWith({ deepgram });
    expect(await browser.nightOn("2026-12-10")).toBe("Night of 10 Dec: 1 run planned within $5.00, 1 begun.");
    expect(checkpoints).toHaveLength(1);
    for (const at of ["page", "owner"] as const) {
      const { html, canary } = await browser.firstScreen(at);
      expect(canary).toBe("Asleep");
      expect(html).not.toMatch(/song|<a\b(?![^>]*href="\/setup")|<audio/i);
    }
  }
});

test("the canary plays the latest Song, and none that says other than the page", async () => {
  const records = tempRecords();
  const first = perchWith({ deepgram: "connected", records, tasks: [GREET, WAVE] });
  await first.browser.nightOn("2026-12-10");
  await first.browser.nightOn("2026-12-11");
  expect(await first.browser.song()).toContain("On the night of 11 Dec");

  // The first Run of another Night changes what the page says, before that Night has a Song.
  first.cage.scriptFor = (run) => (run === 5 ? { hang: true } : undefined);
  setSystemTime(new Date("2026-12-12T02:30:00Z"));
  await first.browser.askForNight();
  while (!(await first.browser.firstScreen()).text.includes("3 of the first 7 nights")) await Bun.sleep(1);
  expect(await first.browser.songLink()).toBeNull();
  await first.perch.stop();

  const { browser } = perchWith({ deepgram: "connected", records, tasks: [GREET, WAVE] });
  expect(await browser.songLink()).toBeNull();
  await browser.nightOn("2026-12-13");
  expect(await browser.song()).toContain("4 of the first 7 nights are in");
});

test("a Song is there to be pressed and never plays by itself, and Safari can ask for it in parts", async () => {
  const { browser, perch } = perchWith({ deepgram: "connected" });
  await browser.nightOn("2026-12-10");
  expect(await browser.home()).not.toMatch(/<audio|autoplay/);

  const link = new URL((await browser.songLink())!, perch.page);
  const part = await fetch(link, { headers: { range: "bytes=3-9" } });
  expect(part.status).toBe(206);
  expect(part.headers.get("content-type")).toBe("audio/mpeg");
  expect(await part.text()).toBe("verdict");
  const all = await (await fetch(link)).text();
  expect(part.headers.get("content-range")).toBe(`bytes 3-9/${all.length}`);
  expect((await fetch(new URL("/songs/99", perch.page))).status).toBe(404);
});
