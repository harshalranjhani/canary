import { expect, test } from "bun:test";
import { totals } from "../src/timesheet.ts";

test("adds up each project", () => {
  expect(
    totals([
      { project: "garden", time: "1h 30m" },
      { project: "kitchen", time: "20m" },
      { project: "garden", time: "45m" },
    ]),
  ).toEqual([
    { project: "garden", time: "2h 15m" },
    { project: "kitchen", time: "20m" },
  ]);
});
