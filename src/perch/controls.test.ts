import { expect, setSystemTime, test } from "bun:test";
import { CURRENT, PREVIOUS } from "./arms.ts";
import { passing } from "./testing/fake-cage.ts";
import { GREET, perchWith, readable, tempRecords } from "./testing/harness.ts";
import type { Repository } from "./testing/repository.ts";

const WAVE = { ...GREET, id: "wave", title: "Wave as well" };
const GREETER: Repository = {
  name: "owner/greeter",
  commits: [
    { message: "Greet the world", files: { "greet.ts": "1\n", "greet.test.ts": "1\n" } },
    { message: "Greet people by name", files: { "greet.ts": "2\n", "greet.test.ts": "2\n" } },
  ],
};

test("Run now starts a Night's worth of Runs at once", async () => {
  const { browser } = perchWith({ tasks: [GREET, WAVE], arms: [CURRENT, PREVIOUS] });
  setSystemTime(new Date("2026-12-29T15:00:00Z"));
  expect((await browser.askForRun()).status).toBe(200);
  expect(await browser.settled()).toHaveLength(4);
  expect(await browser.lastNight()).toBe("Night of 29 Dec: 4 runs planned within $5.00, 4 begun.");
});

test("a new budget is used from the next Night, and is still there after a restart", async () => {
  const records = tempRecords();
  const { browser, perch } = perchWith({ records, tasks: [GREET, WAVE] });
  expect(await browser.settings()).toMatchObject({ budget: "5.00" });
  await browser.runOn("2026-12-28");
  expect((await browser.press("/settings", { budget: "0.4" })).status).toBe(200);
  expect(await browser.lastNight()).toContain("planned within $5.00");
  expect((await browser.section("how")).text).toContain("$0.40, the most a night is meant to spend");
  expect(await browser.nightOn("2026-12-29")).toContain("2 runs planned within $0.40");
  await perch.stop();

  const again = perchWith({ records, tasks: [GREET, WAVE] });
  expect(await again.browser.settings()).toMatchObject({ budget: "0.40" });
});

test("a Night under way keeps the budget it began with", async () => {
  const { browser, cage } = perchWith({ tasks: [GREET, WAVE] });
  let release = false;
  cage.scriptFor = (run) => (run === 0 && !release ? { ...passing(), hang: true } : undefined);
  await browser.askForNight();
  await browser.press("/settings", { budget: "0.01" });
  release = true;
  expect(await browser.nightOver()).toContain("2 runs planned within $5.00, 2 begun.");
});

test("a new run time changes the schedule and keeps its time zone", async () => {
  const { browser, schedule } = perchWith({ timeZone: "Asia/Kolkata" });
  expect(await browser.settings()).toMatchObject({ time: "02:30" });
  expect(readable(await browser.home("owner"))).toContain("Asia/Kolkata");
  expect((await browser.press("/settings", { time: "08:09" })).status).toBe(200);
  expect(await browser.settings()).toEqual({ budget: "5.00", time: "08:09" });
  expect(schedule.now).toEqual({ time: "08:09", timeZone: "Asia/Kolkata" });
});

test("a budget or run time that makes no sense is refused, and nothing changes", async () => {
  const { browser } = perchWith({});
  const senseless: Record<string, string>[] = [{ budget: "" }, { budget: "0" }, { budget: "-3" }, { budget: "lots" }, { budget: "Infinity" }, { time: "25:00" }, { time: "" }];
  for (const filledIn of senseless)
    expect((await browser.press("/settings", { budget: "1", ...filledIn })).status).toBe(400);
  expect(await browser.settings()).toEqual({ budget: "5.00", time: "02:30" });
});

test("when the platform won't change the schedule, the Owner is told and nothing is saved", async () => {
  const { browser, schedule } = perchWith({});
  schedule.refuse = "bridge_error";
  const answer = await browser.press("/settings", { budget: "1", time: "04:00" });
  expect(answer.status).toBe(502);
  expect(readable(await answer.text())).toContain("bridge_error");
  expect(await browser.settings()).toEqual({ budget: "5.00", time: "02:30" });
  expect((await browser.press("/settings", { budget: "1" })).status).toBe(200);
  expect(await browser.settings()).toEqual({ budget: "1.00", time: "02:30" });
});

test("without a schedule, or when it can't be read, the page says so and the budget can still be changed", async () => {
  const { browser, schedule } = perchWith({});
  schedule.now = null;
  expect(readable(await browser.home("owner"))).toContain("No night is scheduled");
  await browser.press("/settings", { budget: "1" });
  expect(await browser.settings()).toEqual({ budget: "1.00" });
  schedule.unreadable = true;
  expect(readable(await browser.home("owner"))).toContain("Canary couldn't read its schedule");
  await browser.press("/settings", { budget: "2" });
  expect(await browser.settings()).toEqual({ budget: "2.00" });
});

test("a Visitor sees none of the controls, and the page service refuses every one of the Owner's actions", async () => {
  const { browser, cage, perch } = perchWith({ repository: GREETER });
  const owners = await browser.home("owner");
  const seen = [owners, (await browser.askForCandidates(GREETER.name)).html];
  const actions = [...new Set(["/nights", ...seen.flatMap((html) => [...html.matchAll(/<form[^>]* action="([^"]+)"/g)].map(([, action]) => action!))])];
  expect(actions.toSorted()).toEqual(["/candidates", "/nights", "/repositories", "/runs", "/settings", "/tasks"]);

  const body = "budget=0.01&time=05%3A00&repository=owner%2Fgreeter";
  const headers = { "content-type": "application/x-www-form-urlencoded", host: new URL(perch.owner).host };
  for (const action of actions) {
    expect((await fetch(new URL(action, perch.page), { method: "POST", headers, body })).status).toBe(404);
    expect((await fetch(new URL(`${action}?${body}`, perch.page))).status).toBe(404);
  }
  expect((await browser.home()).match(/<form(?! method="dialog")/)).toBeNull();
  expect(await browser.home("owner")).toBe(owners);
  expect(cage.log).toEqual([]);
});

test("the Owner's actions are refused when another site's page asks for them", async () => {
  const { browser, perch } = perchWith({});
  const elsewhere: Record<string, string>[] = [
    { "sec-fetch-site": "cross-site" },
    // The page service is another origin on the same site.
    { "sec-fetch-site": "same-site", origin: perch.page.slice(0, -1) },
    { origin: "https://elsewhere.test" },
    { origin: "null" },
  ];
  for (const headers of elsewhere)
    for (const action of ["/runs", "/nights", "/settings", "/tasks", "/repositories"])
      expect((await fetch(new URL(action, perch.owner), { method: "POST", headers, body: new URLSearchParams({ budget: "1" }) })).status).toBe(403);
  expect(await browser.squares()).toEqual([]);
  expect(await browser.settings()).toMatchObject({ budget: "5.00" });
  // A browser too old to say which site is asking still says where the page came from.
  const own = { origin: new URL(perch.owner).origin };
  expect((await fetch(new URL("/runs", perch.owner), { method: "POST", headers: own })).status).toBe(200);
});
