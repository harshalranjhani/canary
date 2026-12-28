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
  expect(await browser.budget()).toBe("5.00");
  await browser.runOn("2026-12-28");
  expect((await browser.press("/budget", { budget: "0.4" })).status).toBe(200);
  expect(await browser.lastNight()).toContain("planned within $5.00");
  expect((await browser.section("how")).text).toContain("$0.40, the most a night is meant to spend");
  expect(await browser.nightOn("2026-12-29")).toContain("2 runs planned within $0.40");
  await perch.stop();

  const again = perchWith({ records, tasks: [GREET, WAVE] });
  expect(await again.browser.budget()).toBe("0.40");
});

test("a Night under way keeps the budget it began with", async () => {
  const { browser, cage } = perchWith({ tasks: [GREET, WAVE] });
  let release = false;
  cage.scriptFor = (run) => (run === 0 && !release ? { ...passing(), hang: true } : undefined);
  await browser.askForNight();
  await browser.press("/budget", { budget: "0.01" });
  release = true;
  expect(await browser.nightOver()).toContain("2 runs planned within $5.00, 2 begun.");
});

test("a new run time changes the schedule, keeps its time zone and leaves the budget alone", async () => {
  const { browser, schedule } = perchWith({ timeZone: "Asia/Kolkata" });
  expect(await browser.runTime()).toBe("02:30");
  expect(readable(await browser.home("owner"))).toContain("Asia/Kolkata");
  expect((await browser.press("/run-time", { time: "08:09" })).status).toBe(200);
  expect(await browser.runTime()).toBe("08:09");
  expect(await browser.budget()).toBe("5.00");
  expect(schedule.now).toEqual({ time: "08:09", timeZone: "Asia/Kolkata" });
});

test("a budget or run time that makes no sense is refused, and nothing changes", async () => {
  const { browser } = perchWith({});
  for (const budget of ["", "0", "-3", "lots", "Infinity"]) expect((await browser.press("/budget", { budget })).status).toBe(400);
  for (const time of ["", "25:00", "2:30"]) expect((await browser.press("/run-time", { time })).status).toBe(400);
  expect(await browser.budget()).toBe("5.00");
  expect(await browser.runTime()).toBe("02:30");
});

test("when the platform won't change the schedule, the Owner is told why", async () => {
  const { browser, schedule } = perchWith({});
  schedule.refuse = "bridge_error";
  const answer = await browser.press("/run-time", { time: "04:00" });
  expect(answer.status).toBe(502);
  expect(readable(await answer.text())).toContain("bridge_error");
  expect(await browser.runTime()).toBe("02:30");
});

test("the page says so when there is no schedule, when it can't be read, and when it isn't once a day", async () => {
  const { browser, schedule } = perchWith({});
  const owners = async () => readable(await browser.home("owner"));
  schedule.now = null;
  expect(await owners()).toContain("No night is scheduled");
  schedule.unreadable = true;
  expect(await owners()).toContain("Canary couldn't read its schedule");
  schedule.unreadable = false;
  schedule.now = { time: "", timeZone: "UTC" };
  expect(await owners()).toContain("The schedule isn't once a day");
  await browser.press("/budget", { budget: "2" });
  expect(await browser.budget()).toBe("2.00");
});

test("an update can ask what it would interrupt, and only on the Owner service", async () => {
  const { browser, perch } = perchWith({});
  const underWay = async () => (await fetch(new URL("/under-way", perch.owner))).text();
  expect(await underWay()).toBe("");
  await browser.askForRun();
  expect(await underWay()).toStartWith("A night's runs are under way.");
  await browser.settled();
  expect(await underWay()).toBe("");
  expect((await fetch(new URL("/under-way", perch.page))).status).toBe(404);
});

test("a Visitor sees none of the controls, and the page service refuses every one of the Owner's actions", async () => {
  const { browser, cage, perch, setup, trying } = perchWith({ repository: GREETER });
  const owners = await browser.home("owner");
  await setup.open("/setup?step=repository");
  await trying.open("/models?model=OpenRouter:qwen/qwen4-35b-a3b-20261203");
  const seen = [owners, (await browser.askForCandidates(GREETER.name)).html, setup.html, trying.html];
  const actions = [...new Set(["/nights", "/drill", ...seen.flatMap((html) => [...html.matchAll(/<form[^>]* action="([^"]+)"/g)].map(([, action]) => action!))])];
  expect(actions.toSorted()).toEqual(["/budget", "/candidates", "/drill", "/drill-settings", "/models", "/nights", "/repositories", "/run-time", "/runs", "/setup", "/tasks", "/tries"]);

  const body = "budget=0.01&time=05%3A00&repository=owner%2Fgreeter";
  const headers = { "content-type": "application/x-www-form-urlencoded", host: new URL(perch.owner).host };
  for (const action of actions) {
    // The drill is the one thing a Visitor may ask for, and only if the Owner allows it.
    expect((await fetch(new URL(action, perch.page), { method: "POST", headers, body })).status).toBe(action === "/drill" ? 403 : 404);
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
    for (const action of ["/runs", "/nights", "/drill", "/drill-settings", "/budget", "/run-time", "/tasks", "/repositories", "/setup", "/tries"])
      expect((await fetch(new URL(action, perch.owner), { method: "POST", headers, body: new URLSearchParams({ budget: "1" }) })).status).toBe(403);
  expect(await browser.squares()).toEqual([]);
  expect(await browser.budget()).toBe("5.00");
  // A browser too old to say which site is asking still says where the page came from.
  const own = { origin: new URL(perch.owner).origin };
  expect((await fetch(new URL("/runs", perch.owner), { method: "POST", headers: own })).status).toBe(200);
});
