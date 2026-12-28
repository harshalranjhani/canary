import { formatDuration, parseDuration } from "./duration.ts";

export type Entry = { project: string; time: string };

/** The total time for each project, in the order the projects first appear. */
export function totals(entries: Entry[]): Entry[] {
  const seconds = new Map<string, number>();
  for (const { project, time } of entries)
    seconds.set(project, (seconds.get(project) ?? 0) + parseDuration(time));
  return [...seconds].map(([project, total]) => ({ project, time: formatDuration(total) }));
}
