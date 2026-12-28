import { expect, test } from "bun:test";
import { formatDuration, parseDuration } from "../src/duration.ts";

test("formats hours, minutes and seconds", () => {
  expect(formatDuration(0)).toBe("0s");
  expect(formatDuration(59)).toBe("59s");
  expect(formatDuration(5400)).toBe("1h 30m");
  expect(formatDuration(3601)).toBe("1h 1s");
});

test("parses what it formats", () => {
  expect(parseDuration("1h 30m")).toBe(5400);
  expect(parseDuration("45s")).toBe(45);
});

test("refuses what isn't a duration", () => {
  expect(() => formatDuration(-1)).toThrow(RangeError);
  expect(() => parseDuration("")).toThrow(SyntaxError);
  expect(() => parseDuration("soon")).toThrow(SyntaxError);
});
