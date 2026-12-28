import { CURRENT } from "./arms.ts";

/** What Canary's own agent runs on: one fixed model, the same every Night, pinned like an Arm. */
export const OWN_AGENT = { door: CURRENT.door, model: CURRENT.model, upstream: CURRENT.upstream };

const { model, upstream } = OWN_AGENT;

/** Reads the one JSON object in an answer, whatever was written around it. */
export function readObject(answer: string) {
  return JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1));
}

/** Asks Canary's own agent one question and gives its answer as text. */
export async function ask(baseUrl: string, question: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model,
      provider: { only: [upstream.pin], allow_fallbacks: false },
      max_tokens: 1000,
      thinking: { type: "disabled" },
      messages: [{ role: "user", content: question }],
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
  });
  if (!response.ok) throw new Error(`${OWN_AGENT.door} answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const answer = (await response.json()) as { provider?: string; model?: string; content: { type: string; text?: string }[] };
  if (answer.provider !== upstream.name || answer.model !== model)
    throw new Error(`${answer.model} from ${answer.provider} answered; only ${model} from ${upstream.name} should have.`);
  return answer.content.map((part) => part.text ?? "").join("");
}
