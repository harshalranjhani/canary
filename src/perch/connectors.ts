/** Either way with the dashboard page where the Owner looks after it. */
export type ConnectorState = { baseUrl: string; link: string } | { missing: string; link: string };

type Listing = {
  connections: { provider: string; gateway_base_url: string; manage_url: string }[];
  restricted: { provider: string; manage_url: string; access_reason: string }[];
  available: { provider: string; setup_url: string }[];
};

const ANSWER_MS = 20_000;

/** Asks the platform's connector gateway whether this Canary has a connector, and where it is. */
export async function findConnector(bridge: string, name: string): Promise<ConnectorState> {
  const provider = name.toLowerCase();
  const response = await fetch(`${bridge}/v1/gateway/list?provider=${provider}`, { signal: AbortSignal.timeout(ANSWER_MS) });
  if (!response.ok) throw new Error(`The connector gateway answered ${response.status}.`);
  const listing = (await response.json()) as Listing;
  const mine = <T extends { provider: string }>(list: T[]) => list.find((c) => c.provider === provider);

  const connection = mine(listing.connections);
  if (connection) return { baseUrl: connection.gateway_base_url, link: connection.manage_url };
  const restricted = mine(listing.restricted);
  if (restricted)
    return { missing: `${name} is connected, but not to this Canary: ${restricted.access_reason}.`, link: restricted.manage_url };
  return { missing: `${name} isn't connected.`, link: mine(listing.available)?.setup_url ?? "https://fly.io/dashboard" };
}
