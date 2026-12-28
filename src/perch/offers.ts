import type { Arm, Prices } from "./arms.ts";

/** A model one of the Owner's connectors offers, and the Door it is behind. */
export type Offer = {
  door: string;
  /** The id to ask for: the dated one, where there is one, since the other can move to a new snapshot. */
  model: string;
  /** The id the Door answers with. A router leaves the date out, so a move would not show there. */
  answersAs: string;
  /** The id OpenRouter lists it by, which is where its prices are. */
  listed: string;
};

/** What there is to pick from, and what kept a provider's own models out of it. */
export type Offers = { offers: Offer[]; trouble: string | null };

/** One way to reach an offered model. A provider's own API has only itself. */
export type Way = {
  upstream: Arm["upstream"];
  /** Bits a weight, where the upstream says. */
  bits: number | null;
  /** Whether it serves at another speed or priority than usual. */
  special: boolean;
  prices: Prices;
};

/** The connectors that Claude Code can reach a model through: it speaks Anthropic's API, and so do these two. */
export const ROUTER = "OpenRouter";
export const DIRECT = "Anthropic";

type ListedModel = { id: string; canonical_slug: string; supported_parameters?: string[]; endpoints?: string[]; pricing?: Pricing };
type Pricing = { prompt: string; completion: string; input_cache_read?: string; input_cache_write?: string };
type Endpoint = {
  tag: string;
  provider_name: string;
  quantization: string | null;
  service_tier?: string | null;
  status?: number;
  supported_parameters?: string[];
  pricing: Pricing & { overrides?: (Partial<Pricing> & { min_prompt_tokens?: number })[] };
};

const ANSWER_MS = 30_000;

async function read<T>(door: string, url: string): Promise<T> {
  // Anthropic insists on this header. OpenRouter, sent it, leaves the prices out of its list.
  const headers: Record<string, string> = door === DIRECT ? { "anthropic-version": "2023-06-01" } : {};
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(ANSWER_MS) });
  if (!response.ok) throw new Error(`${door} answered ${response.status} when asked for its models.`);
  return ((await response.json()) as { data: T }).data;
}

/** Every model an agent can work with through the Doors there are, by the address of each. */
export async function readOffers(doors: { router: string; direct: string | null }): Promise<Offers> {
  // Trouble with the provider's own API is no reason to go without the router's models.
  let trouble: string | null = null;
  const readOwn = doors.direct
    ? read<{ id: string }[]>(DIRECT, `${doors.direct}/v1/models?limit=1000`).catch((error) => {
        trouble = error instanceof Error ? error.message : String(error);
        return [];
      })
    : [];
  const [listed, own] = await Promise.all([read<ListedModel[]>(ROUTER, `${doors.router}/v1/models`), readOwn]);
  const routed = listed.filter(isUsable).map(({ id, canonical_slug }) => {
    const suffix = id.match(/:.*$/)?.[0] ?? "";
    return { door: ROUTER, model: canonical_slug + suffix, answersAs: id, listed: id };
  });
  // Anthropic's list has no prices, so a model that OpenRouter doesn't know can't be offered: its cost couldn't be shown.
  const direct = own.flatMap(({ id }) => {
    const same = routed.find((offer) => plain(offer.listed) === `anthropic/${plain(id)}`);
    return same ? [{ door: DIRECT, model: id, answersAs: id, listed: same.listed }] : [];
  });
  return { offers: [...direct, ...routed.sort((a, b) => a.model.localeCompare(b.model))], trouble };
}

/** Whether an agent can work with it, its price is known, and it stays the same model: aliases and routers choose another as they please. */
function isUsable({ id, supported_parameters, endpoints, pricing }: ListedModel) {
  if (/^~|^openrouter\/|-latest(:|$)/.test(id) || !(Number(pricing?.prompt) >= 0)) return false;
  return Boolean(supported_parameters?.includes("tools")) && (endpoints?.includes("/api/v1/messages") ?? true);
}

/** "claude-haiku-4-5-20251001" and "claude-haiku-4.5" are one model. */
const plain = (id: string) => id.replace(/-\d{8}$/, "").replaceAll(".", "-");

/** The ways to reach an offered model, leaving out those that are down or can't serve an agent. */
export async function readWays(router: string, { door, listed }: Offer): Promise<Way[]> {
  const { endpoints } = await read<{ endpoints: Endpoint[] }>(ROUTER, `${router}/v1/models/${listed}/endpoints`);
  if (door === DIRECT) {
    const own = endpoints.find(({ tag }) => tag === "anthropic");
    return own ? [{ upstream: null, bits: null, special: false, prices: pricesOf(own) }] : [];
  }
  // Asking for "x" may be answered by "x/fp4" too, and no answer says at how many bits it was made.
  const isExact = ({ tag, quantization }: Endpoint) => endpoints.every((other) => !other.tag.startsWith(`${tag}/`) || other.quantization === quantization);
  return endpoints
    .filter(isExact)
    .filter(({ status, supported_parameters }) => (status ?? 0) >= 0 && supported_parameters?.includes("tools"))
    .map((endpoint) => ({
      upstream: { pin: endpoint.tag, name: endpoint.provider_name },
      bits: Number(endpoint.quantization?.match(/\d+/)?.[0]) || null,
      special: Boolean(endpoint.service_tier),
      prices: pricesOf(endpoint),
    }));
}

function pricesOf({ pricing: { overrides = [], ...usual } }: Endpoint): Prices {
  const longer = overrides.filter(({ min_prompt_tokens }) => min_prompt_tokens);
  return [{ ...usual, min_prompt_tokens: 0 }, ...longer.map((one) => ({ ...usual, ...one }))]
    .map(({ min_prompt_tokens, prompt, input_cache_read, input_cache_write, completion }) => ({
      from: min_prompt_tokens!,
      fresh: Number(prompt),
      cached: Number(input_cache_read ?? prompt),
      written: Number(input_cache_write ?? prompt),
      out: Number(completion),
    }))
    .sort((a, b) => a.from - b.from);
}
