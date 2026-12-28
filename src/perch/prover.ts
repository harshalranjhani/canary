import type { Kit } from "./kit.ts";
import { check, type JobPlan } from "./runner.ts";
import type { Files } from "./tasks.ts";

/** Whether a Task is fair, in words for the Owner, and what the tests printed the last time they surprised. */
export type Finding = { state: "proven" | "rejected"; note: string; output: string };

export type ProofPlan = JobPlan & {
  checkpoint: string;
  kit: Kit;
  /** The real commit, to put in the start state's place. */
  fixed: Files;
};

const TIMES = 3;
const OUTPUT_CHARACTERS = 20_000;

/** Runs a Task's check without the fix and with it, three times each. No model is involved. */
export async function prove(plan: ProofPlan): Promise<Finding> {
  const { cage, checkpoint, kit, fixed, signal } = plan;
  let output = "";
  const passes = async (start: Files, wanted: boolean) => {
    let count = 0;
    for (let time = 0; time < TIMES; time++) {
      // A Perch stopped by now has nothing more to do with the Cage, which another may be using.
      signal.throwIfAborted();
      await cage.restore(checkpoint);
      const checked = await check(plan, "proof", kit, { start });
      if (checked.passed) count++;
      if (checked.passed !== wanted) output = checked.output.slice(-OUTPUT_CHARACTERS);
    }
    return count;
  };
  const without = await passes(kit.start, false);
  const withFix = await passes(fixed, true);

  const rejected = (note: string): Finding => ({ state: "rejected", note, output });
  if ([without, withFix].some((count) => count > 0 && count < TIMES))
    return rejected(`Flaky: its tests passed ${withFix} of ${TIMES} times with the fix, and ${without} of ${TIMES} without it.`);
  if (withFix === 0) return rejected("Its tests fail even with the fix.");
  if (without === TIMES) return rejected("Its tests pass without the fix.");
  return { state: "proven", note: `Its tests failed ${TIMES} of ${TIMES} times without the fix and passed ${TIMES} of ${TIMES} with it.`, output };
}
