import type { Files } from "./tasks.ts";

export type Job = {
  name: string;
  /** Written under the Cage's home folder before the script starts. */
  files: Files;
  env: Record<string, string>;
  /** A shell script. Whatever it writes into $OUT comes back in the result. */
  script: string;
  /** The longest the job can take; the Cage is held awake for this long. */
  seconds: number;
};

export type JobResult = {
  exit: number;
  /** What the script left in $OUT, by file name. */
  outputs: Record<string, string>;
};

/** One rule of a Sprite's network policy. With no rules at all, everything can be reached. */
export type NetworkRule = { include?: string; action?: string; domain?: string; methods?: string[]; paths?: string[] };

/** The only way Canary touches the Cage. */
export interface Cage {
  /** Puts the Cage back to a checkpoint, waking it first if it sleeps. */
  restore(checkpoint: string): Promise<void>;
  /** Keeps the Cage as it is now under a new name, without the jobs that got it there. */
  checkpoint(name: string): Promise<void>;
  /** The network policy the platform holds the Cage to. Nothing inside a Canary can change it. */
  network(): Promise<NetworkRule[]>;
  /** Keeps the Perch from falling asleep over work the platform can't see. Each call replaces the last. */
  stayAwake(seconds: number): Promise<void>;
  /** Starts a job and returns while it still runs. */
  startJob(job: Job): Promise<void>;
  /** The job's result, or null while it is still running. */
  readResult(name: string): Promise<JobResult | null>;
}
