export type Arm = {
  id: string;
  agent: string;
  version: string;
  model: string;
  /** The id the Door answers with, where that isn't the one it is asked for. */
  answersAs?: string;
  door: string;
  /** The one upstream a router may use: how to ask for it, and the name it answers with. Null when the Door is the provider's own API. */
  upstream: Upstream | null;
  settings: { maxTurns: number; seconds: number; maxOutputTokens: number };
  /** What one Run may cost, in dollars, until Runs have been made that say so. */
  guessedCost: number;
  kind: "frozen";
  /** Set when the Owner tried this model by itself. Nights leave it out, and the canary doesn't judge it. */
  tried?: true;
  /** What its tokens cost, where the Door doesn't say with each answer. */
  prices?: Prices;
};

export type Upstream = { pin: string; name: string };

/** Dollars a token, dearer for a request of so many tokens or more. The first is for any size. */
export type Prices = ({ from: number } & Tokens)[];
/** New to the model, read from its cache, written to its cache, and said by it. */
export type Tokens = { fresh: number; cached: number; written: number; out: number };

/** What some tokens cost, in dollars, at the usual prices or those for a request that size. */
export function costOf(tokens: Tokens, prices: Prices, size = 0) {
  const { fresh, cached, written, out } = prices.findLast(({ from }) => from <= size)!;
  return tokens.fresh * fresh + tokens.cached * cached + tokens.written * written + tokens.out * out;
}

/** An Arm behind a router, which is always pinned to one upstream. */
type RoutedArm = Arm & { upstream: Upstream };

export const CURRENT: RoutedArm = {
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
export const PREVIOUS: RoutedArm = { ...CURRENT, id: "previous", model: "deepseek/deepseek-v4.1-flash-1017" };

/** The same snapshot from the cheapest upstream, at 4 bits. */
export const CHEAPEST: RoutedArm = { ...CURRENT, id: "cheapest", upstream: { pin: "primalabs/mxfp4", name: "PrimaLabs" } };

/** A model the drill can put in place of an Arm's own, and how it is reached. */
export type WeakerModel = Pick<RoutedArm, "model" | "door" | "upstream" | "guessedCost">;

/**
 * What the Owner can choose from for the drill. Only small models are here, so that it can never be a
 * frontier one. Upstreams and prices are from OpenRouter's public list of 28 December 2026.
 */
export const WEAKER_MODELS: [WeakerModel, ...WeakerModel[]] = [
  // The cheapest that failed a real Task: three real Runs of a drill cost $0.001.
  { model: "mistralai/mistral-nemo", door: "OpenRouter", upstream: { pin: "io-net/fp8", name: "Io Net" }, guessedCost: 0.01 },
  { model: "meta-llama/llama-3.1-8b-instruct", door: "OpenRouter", upstream: { pin: "groq", name: "Groq" }, guessedCost: 0.01 },
  { model: "thinkingmachines/inkling-2-mini", door: "OpenRouter", upstream: { pin: "darkbloom/nvfp4", name: "Darkbloom" }, guessedCost: 0.01 },
  { model: "qwen/qwen4-35b-a3b", door: "OpenRouter", upstream: { pin: "venice/fp8", name: "Venice" }, guessedCost: 0.01 },
];

/** The model id and the upstream that every answer to an Arm should name. */
export const expected = ({ model, answersAs, upstream }: Arm) => ({ model: answersAs ?? model, upstream: upstream?.name ?? NOT_REPORTED });

/** What stands for a model or an upstream that an answer didn't name. */
export const NOT_REPORTED = "not reported";

/** An Arm as the page shows it: what it is, and the Door it is reached through. */
export function describe(arm: Arm) {
  return `${arm.agent} ${arm.version} · ${describeModel(arm)}`;
}

export function describeModel({ model, door, upstream, tried }: Pick<Arm, "model" | "door" | "upstream" | "tried">) {
  const name = model.split("/").at(-1);
  if (!upstream) return `${name} · direct from ${door}`;
  // One model can be tried from the same provider at two precisions, which only the pin tells apart.
  const which = tried ? [upstream.name, ...upstream.pin.split("/").slice(1)].join(" ") : upstream.name;
  return `${name} · via ${door} (${which})`;
}
