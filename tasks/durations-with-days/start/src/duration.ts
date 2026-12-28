const UNITS: [name: string, seconds: number][] = [
  ["h", 3600],
  ["m", 60],
  ["s", 1],
];

/** 5400 becomes "1h 30m". Units that are zero are left out. */
export function formatDuration(seconds: number): string {
  if (!Number.isInteger(seconds) || seconds < 0) throw new RangeError(`not a duration: ${seconds}`);
  if (seconds === 0) return "0s";
  const parts: string[] = [];
  let left = seconds;
  for (const [name, size] of UNITS) {
    const count = Math.floor(left / size);
    if (count > 0) parts.push(`${count}${name}`);
    left -= count * size;
  }
  return parts.join(" ");
}

/** "1h 30m" becomes 5400. */
export function parseDuration(text: string): number {
  const match = text.trim().match(/^(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?$/);
  if (!match || !text.trim()) throw new SyntaxError(`not a duration: "${text}"`);
  const [, hours = "0", minutes = "0", seconds = "0"] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}
