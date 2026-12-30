import { costOf, NOT_REPORTED, type Prices } from "./arms.ts";

export type Numbers = {
  turns: number | null;
  tokensIn: number;
  tokensCached: number;
  tokensOut: number;
  cost: number;
  /** Every model id and upstream that answered, in the order they first did. */
  models: string[];
  upstreams: string[];
};

export type AgentStream = {
  numbers: Numbers;
  /** The conversation without the accounting events, one JSON object a line. */
  transcript: string;
  /** The agent's own word for its version, if it got as far as starting. */
  version: string | null;
  /** The status the Door gave when it, and not the agent, ended the job. */
  doorError: number | "no status" | null;
  /** Whether the agent stopped by itself or at its limit on turns, and not because it crashed or was killed. */
  ended: boolean;
  /** Whether it was its limit on turns that stopped it. */
  outOfTurns: boolean;
  outOfTokens: boolean;
};

/** Reads Claude Code's stream-json output (spec.md, items 1, 3, 4, 5 and 11). The prices are for a Door that doesn't say what an answer cost. */
export function readAgentStream(text: string, prices?: Prices): AgentStream {
  const models = new Set<string>();
  const upstreams = new Set<string>();
  const numbers = { turns: null as number | null, tokensIn: 0, tokensCached: 0, tokensOut: 0, cost: 0 };
  const transcript: string[] = [];
  let version: AgentStream["version"] = null;
  let doorError: AgentStream["doorError"] = null;
  let stopReason: string | null = null;
  let ended = false;
  let outOfTurns = false;
  let outOfTokens = false;

  for (const line of parseLines(text)) {
    if (line.type !== "stream_event") {
      transcript.push(JSON.stringify(line));
      if (line.type === "system" && line.subtype === "init") version = line.claude_code_version ?? null;
      if (line.type === "result") {
        numbers.turns = line.num_turns ?? null;
        ended = line.subtype !== "error_during_execution";
        outOfTurns = line.subtype === "error_max_turns";
        // `subtype` still says "success" here (spec.md, item 5).
        outOfTokens = line.is_error === true && line.api_error === "max_output_tokens";
        const status = line.api_error_status ?? null;
        // The agent can report the model's own refusal as an API error too.
        const byModel = status === null && stopReason === "refusal";
        if (line.is_error && line.terminal_reason === "api_error" && !byModel && !outOfTokens) doorError = status ?? "no status";
      }
      continue;
    }
    const { event } = line;
    if (event.type === "message_start") {
      models.add(event.message.model ?? NOT_REPORTED);
      upstreams.add(event.message.provider ?? NOT_REPORTED);
    }
    if (event.type === "message_delta") {
      stopReason = event.delta?.stop_reason ?? null;
      const usage = event.usage ?? {};
      const tokens = {
        fresh: usage.input_tokens ?? 0,
        cached: usage.cache_read_input_tokens ?? 0,
        written: usage.cache_creation_input_tokens ?? 0,
        out: usage.output_tokens ?? 0,
      };
      numbers.tokensIn += tokens.fresh + tokens.written;
      numbers.tokensCached += tokens.cached;
      numbers.tokensOut += tokens.out;
      numbers.cost += usage.cost ?? (prices ? costOf(tokens, prices, tokens.fresh + tokens.cached + tokens.written) : 0);
    }
  }
  return {
    numbers: { ...numbers, models: [...models], upstreams: [...upstreams] },
    transcript: transcript.join("\n"),
    version,
    doorError,
    ended,
    outOfTurns,
    outOfTokens,
  };
}

/** A stopped agent can leave its last line half written, so lines that don't parse are skipped. */
export function parseLines(text: string): any[] {
  return text.split("\n").flatMap((line) => {
    try {
      const value = JSON.parse(line);
      return value && typeof value === "object" ? [value] : [];
    } catch {
      return [];
    }
  });
}
