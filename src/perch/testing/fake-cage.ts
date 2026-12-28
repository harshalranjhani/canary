import policy from "../../cage/network.json";
import type { Cage, Job, JobResult, NetworkRule } from "../cage.ts";

export type Script = {
  agent?: Partial<JobResult>;
  check?: Partial<JobResult>;
  /** A result that never arrives, as when the Cage dies mid-Run. */
  hang?: boolean;
  /** What the platform says when it refuses the restore. */
  refuseRestore?: string;
  /** What each try at building the Cage leaves, in order. */
  builds?: Partial<JobResult>[];
  /** What the platform says when it refuses the checkpoint. */
  refuseCheckpoint?: string;
  /** The Cage's network policy, if not the one the install sets. */
  network?: NetworkRule[];
};

/** A Cage that answers from a script and keeps a log of what it was asked. */
export class FakeCage implements Cage {
  log: string[] = [];
  jobs: Job[] = [];
  disk = new Set<string>();
  /** The files in the Cage at the moment each job started. */
  seen: string[][] = [];

  /** What to do instead for some Runs, counting from the first as 0. */
  scriptFor: ((run: number) => Script | undefined) | null = null;
  private runs = 0;

  constructor(public script: Script) {}

  private get now() {
    return this.scriptFor?.(this.runs - 1) ?? this.script;
  }

  async restore(checkpoint: string) {
    this.log.push(`restore ${checkpoint}`);
    this.runs++;
    if (this.now.refuseRestore) throw new Error(this.now.refuseRestore);
    this.disk.clear();
  }

  async startJob(job: Job) {
    this.log.push(job.name.replace(/^(drill-)?run-\d+-/, ""));
    this.jobs.push(job);
    for (const path of Object.keys(job.files)) this.disk.add(path);
    this.seen.push([...this.disk]);
  }

  async checkpoint(name: string) {
    this.log.push(`checkpoint ${name}`);
    if (this.script.refuseCheckpoint) throw new Error(this.script.refuseCheckpoint);
  }

  async stayAwake() {}

  async network() {
    return this.script.network ?? policy.rules;
  }

  async readResult(name: string): Promise<JobResult | null> {
    if (this.now.hang) return null;
    if (name === "build") return { exit: 0, outputs: {}, ...this.script.builds!.shift() };
    const { agent, check } = this.now;
    if (!name.endsWith("agent")) return { exit: 0, outputs: {}, ...check };
    const outputs = { ...agent?.outputs };
    // Whichever model was asked for is the one that answers, unless the script names another. OpenRouter
    // leaves the snapshot's date out of the name it answers with, and a provider's own API doesn't.
    const model = this.jobs.at(-1)!.env.ANTHROPIC_MODEL!;
    const asked = model.includes("/") ? model.replace(/-\d{8}$/, "") : model;
    if (outputs.stream) outputs.stream = outputs.stream.replaceAll(`"${MODEL}"`, `"${asked}"`);
    return { exit: 0, ...agent, outputs };
  }
}

const MODEL = "deepseek/deepseek-v4.1-flash-1214";

/** `provider` and `cost` are null where the Door reports none, as a provider's own API doesn't. */
type Response = { provider?: string | null; model?: string; in?: number; cached?: number; written?: number; out?: number; cost?: number | null; stop?: string };
/** JSON leaves out what is undefined. */
const reported = <T>(value: T | null | undefined, usual: T) => (value === null ? undefined : (value ?? usual));

/** Claude Code's stream, in the shape ticket 04 recorded from the real one. */
export function stream(responses: Response[], ending: object = {}): string {
  const lines: object[] = [{ type: "system", subtype: "init", claude_code_version: "2.1.286" }];
  for (const r of responses) {
    lines.push({
      type: "stream_event",
      event: {
        type: "message_start",
        message: { model: r.model ?? MODEL, provider: reported(r.provider, "StepFun") },
      },
    });
    lines.push({
      type: "stream_event",
      event: {
        type: "message_delta",
        delta: { stop_reason: r.stop ?? "tool_use" },
        usage: {
          input_tokens: r.in ?? 0,
          cache_read_input_tokens: r.cached ?? 0,
          cache_creation_input_tokens: r.written,
          output_tokens: r.out ?? 0,
          cost: reported(r.cost, 0),
        },
      },
    });
  }
  lines.push(
    { type: "assistant", message: { content: [{ type: "text", text: "Reading <greet.ts> first." }] } },
    {
      type: "assistant",
      message: { content: [{ type: "tool_use", name: "Edit", input: { file_path: "greet.ts" } }] },
    },
    { type: "user", message: { content: [{ type: "tool_result", content: "greet.ts updated" }] } },
    {
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 5,
      // Claude Code's own total is wrong for this model, so nothing may show it.
      total_cost_usd: 0.111,
      result: "Greets by name now.",
      ...ending,
    },
  );
  return lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
}

export const DIFF = `diff --git a/greet.ts b/greet.ts
--- a/greet.ts
+++ b/greet.ts
@@ -1 +1 @@
-export const greet = () => "hello";
+export const greet = (name: string) => \`hello \${name}\`;
`;

/** A Run in which everything goes right. */
export const passing = (): Script => ({
  agent: {
    outputs: {
      stream: stream([
        { in: 16000, cached: 0, out: 100, cost: 0.001 },
        { in: 150, cached: 15872, out: 183, cost: 0.00035 },
      ]),
      diff: DIFF,
      exit: "0",
      seconds: "3.7",
    },
  },
  check: { outputs: { "target-exit": "0", "target-output": "2 pass", "before-exit": "0", "before-output": "7 pass" } },
});

/** Tries at building the Cage. Each goes right except for what it is told to leave instead. */
export const builds = (...tries: Record<string, string>[]): Script => ({
  ...passing(),
  builds: tries.map((left) => ({
    outputs: {
      "agent-version": "2.1.286 (Claude Code)",
      "install-exit": "0",
      "install-output": "3 packages installed",
      "test-exit": "0",
      "test-output": "1 pass",
      "broken-exit": "1",
      ...left,
    },
  })),
});
