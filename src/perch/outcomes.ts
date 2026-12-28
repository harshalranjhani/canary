import type { Records } from "./records.ts";
import type { ShownTask } from "./tasks.ts";

/** What a page is made from. The page service has nothing else to read, so what isn't in here can't be asked for. */
export type Readable = Pick<
  Records,
  "arms" | "nights" | "runs" | "run" | "artifacts" | "drills" | "drillRuns" | "drillArtifacts" | "proofs" | "repositories" | "repository" | "songWords" | "songAudio"
> & { tasks(): ShownTask[] };

/**
 * The records as Visitors may see them: all of a public repository, and of a private one only how its Runs
 * ended. A repository counts as private until GitHub has said that it is public.
 */
export function asVisitorsSee(records: Records): Readable {
  const publicOnes = () => records.repositories().filter(({ isPrivate }) => !isPrivate);
  const isWithheld = () => {
    const open = new Set(publicOnes().map(({ name }) => name.toLowerCase()));
    return (task: ShownTask) => "repository" in task && !open.has(task.repository.toLowerCase());
  };
  const withheldTasks = () => records.tasks().filter(isWithheld());
  const isRunWithheld = () => {
    const withheld = new Set(withheldTasks().map(({ id }) => id));
    return (run: { task: string }) => withheld.has(run.task);
  };
  const withoutNotes = <T extends { task: string; note: string | null }>(runs: T[]) => {
    const withheld = isRunWithheld();
    // A note can quote what the agent or the Cage printed.
    return runs.map((run) => (withheld(run) ? { ...run, note: null } : run));
  };
  const isOpen = (run: { task: string } | null | undefined) => run && !isRunWithheld()(run);

  return {
    arms: () => records.arms(),
    nights: () => records.nights(),
    drills: () => records.drills(),
    tasks() {
      const withheld = isWithheld();
      // A title is the first line of the request, so a number stands in for it.
      return records.tasks().map((task, i) => (withheld(task) ? { id: task.id, title: `Task ${i + 1}`, withheld: true } : task));
    },
    proofs() {
      const withheld = isWithheld();
      return records.proofs().filter(({ task }) => !withheld(task));
    },
    repositories: publicOnes,
    repository(name) {
      const repository = records.repository(name);
      return repository?.isPrivate ? null : repository;
    },
    runs: () => withoutNotes(records.runs()),
    run(id) {
      const run = records.run(id);
      return run && withoutNotes([run])[0]!;
    },
    artifacts: (id) => (isOpen(records.run(id)) ? records.artifacts(id) : null),
    drillRuns: () => withoutNotes(records.drillRuns()),
    drillArtifacts: (id) => (isOpen(records.drillRuns().find((run) => run.id === id)) ? records.drillArtifacts(id) : null),
    songWords: (night) => records.songWords(night),
    songAudio(night) {
      const words = records.songWords(night);
      return words !== null && !withheldTasks().some(({ title }) => words.includes(title)) ? records.songAudio(night) : null;
    },
  };
}
