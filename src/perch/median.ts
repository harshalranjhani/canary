/** The middle one of the figures that are known, or null when none is. */
export function median(figures: (number | null)[]) {
  const sorted = figures.filter((figure) => figure !== null).sort((a, b) => a - b);
  const half = sorted.length / 2;
  if (half === 0) return null;
  return Number.isInteger(half) ? (sorted[half - 1]! + sorted[half]!) / 2 : sorted[Math.floor(half)]!;
}
