export type Arm = {
  id: string;
  agent: string;
  version: string;
  model: string;
  door: string;
  /** The one upstream the Door may use: how to ask for it, and the name it answers with. */
  upstream: { pin: string; name: string };
  settings: { maxTurns: number; seconds: number; maxOutputTokens: number };
  /** What one Run may cost, in dollars, until Runs have been made that say so. */
  guessedCost: number;
  kind: "frozen";
};

export const CURRENT: Arm = {
  id: "current",
  agent: "Claude Code",
  version: "2.1.286",
  model: "deepseek/deepseek-v4.1-flash-1214",
  door: "OpenRouter",
  upstream: { pin: "stepfun/fp8", name: "StepFun" },
  settings: { maxTurns: 30, seconds: 15 * 60, maxOutputTokens: 8000 },
  // The first two real Runs cost $0.002, on a very small Task.
  guessedCost: 0.01,
  kind: "frozen",
};

/** The snapshot before it, from the same upstream at the same quantization. */
export const PREVIOUS: Arm = { ...CURRENT, id: "previous", model: "deepseek/deepseek-v4.1-flash-1017" };

/** The same snapshot from the cheapest upstream, at 4 bits. */
export const CHEAPEST: Arm = { ...CURRENT, id: "cheapest", upstream: { pin: "primalabs/mxfp4", name: "PrimaLabs" } };

/** An Arm as the page shows it: what it is, and the Door it is reached through. */
export function describe(arm: Arm) {
  const model = arm.model.split("/").at(-1);
  return `${arm.agent} ${arm.version} · ${model} · via ${arm.door} (${arm.upstream.name})`;
}
