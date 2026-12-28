import { expect, test } from "bun:test";
import { formatDuration, parseDuration } from "../src/duration.ts";
import { totals } from "../src/timesheet.ts";

test("starts with the days once there is a whole one", () => {
  expect(formatDuration(86399)).toBe("23h 59m 59s");
  expect(formatDuration(86400)).toBe("1d");
  expect(formatDuration(90000)).toBe("1d 1h");
  expect(formatDuration(864061)).toBe("10d 1m 1s");
});

test("parses days", () => {
  expect(parseDuration("1d 1h")).toBe(90000);
  expect(parseDuration("2d")).toBe(172800);
  for (const seconds of [86400, 90061, 864061]) expect(parseDuration(formatDuration(seconds))).toBe(seconds);
});

test("a project's total can pass a day", () => {
  expect(totals([{ project: "garden", time: "20h" }, { project: "garden", time: "1d 6h" }])).toEqual([
    { project: "garden", time: "2d 2h" },
  ]);
});
