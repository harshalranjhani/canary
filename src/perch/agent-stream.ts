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
};

/** Reads Claude Code's stream-json output (spec.md, items 1, 3, 4, 5 and 11). */
export function readAgentStream(text: string): AgentStream {
  const models = new Set<string>();
  const upstreams = new Set<string>();
  const numbers = { turns: null as number | null, tokensIn: 0, tokensCached: 0, tokensOut: 0, cost: 0 };
  const transcript: string[] = [];
  let version: AgentStream["version"] = null;
  let refused: AgentStream["refused"] = null;

  for (const line of parseLines(text)) {
    if (line.type !== "stream_event") {
      transcript.push(JSON.stringify(line));
      if (line.type === "system" && line.subtype === "init") version = line.claude_code_version ?? null;
      if (line.type === "result") {
        numbers.turns = line.num_turns ?? null;
        // `subtype` still says "success" here (spec.md, item 5).
        if (line.is_error && line.terminal_reason === "api_error") refused = line.api_error_status ?? "no status";
      }
      continue;
    }
    const { event } = line;
    if (event.type === "message_start") {
      models.add(event.message.model ?? "not reported");
      upstreams.add(event.message.provider ?? "not reported");
    }
    if (event.type === "message_delta") {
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
