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
  refused: number | "no status" | null;
  /** Whether the agent stopped by itself or at its limit on turns, and not because it crashed or was killed. */
  ended: boolean;
  /** Whether it was its limit on turns that stopped it. */
  outOfTurns: boolean;
};

/** Ways the model itself ends an answer that the agent can report as if the Door had failed. */
const MODEL_STOPS = ["refusal", "max_tokens"];

/** Reads Claude Code's stream-json output (spec.md, items 1, 3, 4, 5 and 11). */
export function readAgentStream(text: string): AgentStream {
  const models = new Set<string>();
  const upstreams = new Set<string>();
  const numbers = { turns: null as number | null, tokensIn: 0, tokensCached: 0, tokensOut: 0, cost: 0 };
  const transcript: string[] = [];
  let version: AgentStream["version"] = null;
  let refused: AgentStream["refused"] = null;
  let stopReason: string | null = null;
  let ended = false;
  let outOfTurns = false;

  for (const line of parseLines(text)) {
    if (line.type !== "stream_event") {
      transcript.push(JSON.stringify(line));
      if (line.type === "system" && line.subtype === "init") version = line.claude_code_version ?? null;
      if (line.type === "result") {
        numbers.turns = line.num_turns ?? null;
        ended = line.subtype !== "error_during_execution";
        outOfTurns = line.subtype === "error_max_turns";
        // `subtype` still says "success" here (spec.md, item 5).
        const status = line.api_error_status ?? null;
        const byModel = status === null && MODEL_STOPS.includes(stopReason ?? "");
        if (line.is_error && line.terminal_reason === "api_error" && !byModel) refused = status ?? "no status";
      }
      continue;
    }
    const { event } = line;
    if (event.type === "message_start") {
      models.add(event.message.model ?? "not reported");
      upstreams.add(event.message.provider ?? "not reported");
    }
    if (event.type === "message_delta") {
      stopReason = event.delta?.stop_reason ?? null;
      numbers.tokensIn += event.usage?.input_tokens ?? 0;
      numbers.tokensCached += event.usage?.cache_read_input_tokens ?? 0;
      numbers.tokensOut += event.usage?.output_tokens ?? 0;
      numbers.cost += event.usage?.cost ?? 0;
    }
  }
  return {
    numbers: { ...numbers, models: [...models], upstreams: [...upstreams] },
    transcript: transcript.join("\n"),
    version,
    refused,
    ended,
    outOfTurns,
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
