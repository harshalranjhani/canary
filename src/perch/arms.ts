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

/** A model the drill can put in place of an Arm's own, and how it is reached. */
export type WeakerModel = Pick<Arm, "model" | "door" | "upstream" | "guessedCost">;

/**
 * What the Owner can choose from for the drill. Only small models are here, so that it can never be a
 * frontier one. Upstreams and prices are from OpenRouter's public list of 28 December 2026.
 */
export const WEAKER_MODELS: [WeakerModel, ...WeakerModel[]] = [
  { model: "meta-llama/llama-3.1-8b-instruct", door: "OpenRouter", upstream: { pin: "groq", name: "Groq" }, guessedCost: 0.01 },
  { model: "mistralai/mistral-nemo", door: "OpenRouter", upstream: { pin: "io-net/fp8", name: "Io Net" }, guessedCost: 0.01 },
  { model: "thinkingmachines/inkling-2-mini", door: "OpenRouter", upstream: { pin: "darkbloom/nvfp4", name: "Darkbloom" }, guessedCost: 0.01 },
  { model: "qwen/qwen4-35b-a3b", door: "OpenRouter", upstream: { pin: "venice/fp8", name: "Venice" }, guessedCost: 0.01 },
];

/** An Arm as the page shows it: what it is, and the Door it is reached through. */
export function describe(arm: Arm) {
  return `${arm.agent} ${arm.version} · ${describeModel(arm)}`;
}

export function describeModel({ model, door, upstream }: Pick<Arm, "model" | "door" | "upstream">) {
  return `${model.split("/").at(-1)} · via ${door} (${upstream.name})`;
}
