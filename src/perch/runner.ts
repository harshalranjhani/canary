import { readAgentStream, type AgentStream, type Numbers } from "./agent-stream.ts";
import { expected, type Arm } from "./arms.ts";
import type { Cage, Job, JobResult } from "./cage.ts";
import { readCause, type Cause } from "./cause.ts";
import { cageScript, TESTS_SECONDS, type Kit } from "./kit.ts";
import { ask } from "./own-agent.ts";
import type { Files, Task } from "./tasks.ts";

export type Finished = {
  outcome: "passed" | "failed";
  /** Null only when the Run passed. */
  cause: Cause | null;
  /** What there is to add to the cause. */
  note: string | null;
  numbers: Numbers;
  seconds: number | null;
  transcript: string;
  diff: string;
  testOutput: string;
};

/** What it takes to have the Cage do a job. */
export type JobPlan = {
  cage: Cage;
  pollMs: number;
  /** The longest to wait for a job, if not the job's own limit. */
  waitSeconds?: number;
  /** Ends the wait when the Perch stops. */
  signal: AbortSignal;
};

/** What a Run is made of. */
export type RunPlan = JobPlan & {
  checkpoint: string;
  task: Task;
  kit: Kit;
  arm: Arm;
  /** Where the Arm's Door is, as seen from a Sprite. */
  baseUrl: string;
  /** Where Canary's own agent reaches its model. */
  modelUrl: string;
  /** Names this Run's jobs in the Cage. */
  name: string;
};

/** Longer than waking the Cage and restoring it can take. */
const RESTORING_SECONDS = 5 * 60;
/** Longer than asking Canary's own agent once can take. */
const THINKING_SECONDS = 3 * 60;

/** One Arm attempts one Task once, in a Cage restored for it. */
export async function attempt(run: RunPlan): Promise<Finished> {
  const { cage, kit, arm } = run;
  // Filled in as the Run goes, so that whatever was seen before trouble is kept.
  const finished: Finished = {
    outcome: "failed",
    cause: null,
    note: null,
    numbers: readAgentStream("").numbers,
    seconds: null,
    transcript: "",
    diff: "",
    testOutput: "",
  };
  try {
    await cage.stayAwake(RESTORING_SECONDS);
    await cage.restore(run.checkpoint);

    const { outputs } = await doJob(run, await agentJob(run));
    const said = readAgentStream(outputs.stream ?? "", arm.prices);
    finished.numbers = said.numbers;
    finished.transcript = said.transcript;
    finished.seconds = outputs.seconds ? Number(outputs.seconds) : null;
    finished.diff = outputs.diff ?? "";
    checkWhoAnswered(said, arm, outputs);
    const limit = limitReached(said, arm, outputs);
    if (!said.ended && !limit) throw new Error(`The agent broke off before it was done. ${howItEnded(outputs)}`);

    const added = (outputs.added ?? "").split("\0").filter(Boolean);
    const { passed, output, targetExit, beforeExit } = await check(run, `${run.name}-check`, kit, { added });
    finished.testOutput = output;
    if (passed) return { ...finished, outcome: "passed" };

    const { diff, transcript } = finished;
    const askOwnAgent = async (question: string) => {
      await cage.stayAwake(THINKING_SECONDS);
      return ask(run.modelUrl, question, run.signal);
    };
    return { ...finished, ...(await readCause({ task: run.task, limit, diff, transcript, targetExit, beforeExit }, askOwnAgent)) };
  } catch (error) {
    return { ...finished, cause: "ours", note: error instanceof Error ? error.message : String(error) };
  }
}

/** A Run counts only if its Arm made it: that agent, that model, and that upstream for every answer. */
function checkWhoAnswered({ numbers, version, doorError }: AgentStream, arm: Arm, outputs: JobResult["outputs"]) {
  if (doorError) throw new Error(`${arm.door} refused the request (${doorError}).`);
  if (numbers.models.length === 0) throw new Error(`The agent never reached the model. ${howItEnded(outputs)}`);
  if (version !== arm.version) throw new Error(`${arm.agent} ${version} ran; the page says ${arm.version}.`);
  for (const [answered, wanted] of [
    [numbers.upstreams, expected(arm).upstream],
    [numbers.models, expected(arm).model],
  ] as const) {
    if (answered.some((name) => name !== wanted))
      throw new Error(`${answered.join(", ")} answered; only ${wanted} should have.`);
  }
}

/** The limit that stopped the agent, in words, if one did. */
function limitReached({ outOfTurns, outOfTokens }: AgentStream, { settings }: Arm, { exit, seconds }: JobResult["outputs"]) {
  if (outOfTokens) return `${settings.maxOutputTokens} output tokens`;
  if (outOfTurns) return `${settings.maxTurns} turns`;
  // `timeout` answers 137 when it had to kill the agent, and so does an agent killed for its memory, but sooner.
  const status = exit?.trim();
  const outOfTime = status === "124" || (status === "137" && Number(seconds) >= settings.seconds);
  if (!outOfTime) return null;
  return settings.seconds < 120 ? `${settings.seconds} seconds` : `${settings.seconds / 60} minutes`;
}

function howItEnded({ exit, errors }: JobResult["outputs"]) {
  return `It ended with ${exit?.trim() || "no status"}: ${errors?.trim() || "no message"}`;
}

async function agentJob({ name, task, kit, arm, baseUrl }: RunPlan): Promise<Job> {
  const { maxTurns, seconds, maxOutputTokens } = arm.settings;
  return {
    name: `${name}-agent`,
    files: kit.start,
    script: await cageScript("place", "agent"),
    seconds: seconds + 60,
    env: {
      REQUEST: task.request,
      AGENT_SECONDS: String(seconds),
      MAX_TURNS: String(maxTurns),
      ANTHROPIC_BASE_URL: baseUrl,
      // Not a key: the gateway holds the real one. Without a word here the agent asks for a login.
      ANTHROPIC_AUTH_TOKEN: "none",
      ANTHROPIC_API_KEY: "",
      ANTHROPIC_MODEL: arm.model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: arm.model,
      ANTHROPIC_DEFAULT_SONNET_MODEL: arm.model,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: arm.model,
      CLAUDE_CODE_SUBAGENT_MODEL: arm.model,
      // Only a router knows of upstreams; a provider's own API would refuse to be told of them.
      ...(arm.upstream && { CLAUDE_CODE_EXTRA_BODY: JSON.stringify({ provider: { only: [arm.upstream.pin], allow_fallbacks: false } }) }),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(maxOutputTokens),
      CLAUDE_CODE_MAX_RETRIES: "1",
    },
  };
}

/** How a Task's tests ended. */
export type Checked = {
  passed: boolean;
  targetExit: string;
  /** Null when there is no second command. */
  beforeExit: string | null;
  output: string;
};

/** Puts the commit's tests in and runs the check, on what the agent left or, given a start state, on that. */
export async function check(plan: JobPlan, name: string, kit: Kit, on: { added: string[] } | { start: Files }): Promise<Checked> {
  const proof = "start" in on;
  const { outputs } = await doJob(plan, {
    name,
    files: proof ? { ...on.start, ...kit.tests([]) } : kit.tests(on.added),
    script: proof ? await cageScript("place", "check") : await cageScript("check"),
    seconds: 2 * TESTS_SECONDS + 60,
    env: { TESTS_SECONDS: String(TESTS_SECONDS), TARGET_CHECK: kit.targetCheck, BEFORE_CHECK: kit.beforeCheck ?? "" },
  });
  if (outputs["database-error"]) throw new Error("The temporary PostgreSQL test database could not start. Try again.");
  const targetExit = outputs["target-exit"]?.trim();
  const beforeExit = kit.beforeCheck === null ? null : outputs["before-exit"]?.trim();
  if (!targetExit || beforeExit === undefined || beforeExit === "") throw new Error("The tests never ran.");
  // Node's test runner exits successfully even if every suite skipped.
  if (targetExit === "0" && /^(?:ℹ |# )tests 0\s*$/m.test(outputs["target-output"] ?? ""))
    throw new Error("The test command ran zero tests. Check for skipped suites or missing test services.");
  const output = [section(kit.targetCheck, outputs, "target"), ...(kit.beforeCheck === null ? [] : [section(kit.beforeCheck, outputs, "before")])];
  return { passed: [targetExit, beforeExit ?? "0"].every((exit) => exit === "0"), targetExit, beforeExit, output: output.join("\n") };
}

function section(command: string, outputs: Record<string, string>, which: string) {
  return `$ ${command}\n${outputs[`${which}-output`] ?? ""}\nexit ${outputs[`${which}-exit`]?.trim() ?? "unknown"}\n`;
}

/** Starts a job in the Cage and waits for its result. */
export async function doJob(run: JobPlan, job: Job): Promise<JobResult> {
  // The Perch can have been stopped while the Cage was being restored.
  run.signal.throwIfAborted();
  await run.cage.startJob(job);
  const deadline = Date.now() + (run.waitSeconds ?? job.seconds) * 1000;
  let missed = 0;
  while (Date.now() < deadline) {
    await Bun.sleep(run.pollMs);
    run.signal.throwIfAborted();
    try {
      const result = await run.cage.readResult(job.name);
      if (result) return result;
      missed = 0;
    } catch (error) {
      // The platform drops an exec now and then; the job itself carries on.
      if (++missed === 5) throw error;
    }
  }
  throw new Error("The Cage didn't answer in time.");
}
