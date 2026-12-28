/** What the fake connectors offer, in the shapes OpenRouter and Anthropic answered with on 28 December 2026 or document. */
const model = (id: string, dated = id, more: object = {}) => ({
  id,
  canonical_slug: dated,
  supported_parameters: ["max_tokens", "tools"],
  endpoints: ["/api/v1/chat/completions", "/api/v1/messages"],
  pricing: { prompt: "0.000001", completion: "0.00001" },
  ...more,
});

const upstream = (tag: string, provider_name: string, quantization: string, dollarsPerMillion: [number, number, number], more: object = {}) => {
  const [prompt, input_cache_read, completion] = dollarsPerMillion.map((sum) => String(sum / 1e6));
  return {
    tag,
    provider_name,
    quantization,
    service_tier: null,
    status: 0,
    supported_parameters: ["tools"],
    pricing: { prompt, input_cache_read, completion },
    ...more,
  };
};

export const OPENROUTER_MODELS = [
  model("qwen/qwen4-35b-a3b", "qwen/qwen4-35b-a3b-20261203"),
  model("deepseek/deepseek-v4.1-flash-1214", "deepseek/deepseek-v4.1-flash-20261214"),
  model("anthropic/claude-haiku-5.5", "anthropic/claude-haiku-5.5-20261007"),
  model("thinkingmachines/inkling-2-mini", "thinkingmachines/inkling-2-mini-20261120"),
  model("prose/no-tools", "prose/no-tools", { supported_parameters: ["max_tokens"] }),
  model("priceless/new-model", "priceless/new-model", { pricing: undefined }),
  model("~qwen/qwen-latest"),
  model("openai/gpt-chat-latest", "openai/gpt-chat-latest-20260505"),
  model("qwen/qwen4-35b-a3b:batch", "qwen/qwen4-35b-a3b-20261203", { endpoints: ["/api/v1/chat/completions"] }),
  model("openrouter/auto", "openrouter/auto", { pricing: { prompt: "-1", completion: "-1" } }),
];

export const OPENROUTER_UPSTREAMS: Record<string, object[]> = {
  "qwen/qwen4-35b-a3b": [
    upstream("nextbit/fp4", "NextBit", "fp4", [0.5, 0.05, 5]),
    upstream("primeintellect/flex", "PrimeIntellect", "fp8", [0.5, 0.05, 5], { service_tier: "flex" }),
    upstream("venice/fp8", "Venice", "fp8", [1, 0.1, 10]),
    upstream("wafer/fp8", "Wafer", "fp8", [20, 2, 200]),
    // Asking for "loose" could be answered by the 4-bit one under it.
    upstream("loose", "Loose", "fp8", [0.1, 0.01, 1]),
    upstream("loose/fp4", "Loose", "fp4", [30, 3, 300]),
    upstream("mute/fp8", "Mute", "fp8", [0.1, 0.01, 1], { supported_parameters: ["max_tokens"] }),
    upstream("down/fp8", "Down", "fp8", [0.1, 0.01, 1], { status: -2 }),
  ],
  "thinkingmachines/inkling-2-mini": [
    upstream("primeintellect/flex", "PrimeIntellect", "fp4", [0.5, 0.05, 5], { service_tier: "flex" }),
    upstream("chutes/fp4", "Chutes", "fp4", [1, 0.1, 10]),
  ],
  "deepseek/deepseek-v4.1-flash-1214": [upstream("stepfun/fp8", "StepFun", "fp8", [0.075, 0.0015, 0.3])],
  "anthropic/claude-haiku-5.5": [
    upstream("amazon-bedrock", "Amazon Bedrock", "unknown", [9, 9, 9]),
    upstream("anthropic", "Anthropic", "unknown", [1, 0.1, 10], {
      pricing: {
        prompt: "0.000001",
        input_cache_read: "0.0000001",
        input_cache_write: "0.000002",
        completion: "0.00001",
        overrides: [{ min_prompt_tokens: 100000, prompt: "0.000005", input_cache_read: "0.0000005", input_cache_write: "0.00001", completion: "0.00005" }],
      },
    }),
  ],
};

/** Anthropic's own list gives no prices. */
export const ANTHROPIC_MODELS = [
  { type: "model", id: "claude-haiku-5-5-20261007", display_name: "Claude Haiku 5.5" },
  { type: "model", id: "claude-unpriced-9", display_name: "Claude Unpriced 9" },
];
