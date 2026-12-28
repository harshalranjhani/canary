export type DoorState = { baseUrl: string } | { missing: string; link: string };

type Listing = {
  connections: { provider: string; gateway_base_url: string }[];
  restricted: { provider: string; manage_url: string; access_reason: string }[];
  available: { provider: string; setup_url: string }[];
};

/** Asks the platform's connector gateway whether a Door is open, and where it is. */
export async function findDoor(bridge: string, door: string): Promise<DoorState> {
  const provider = door.toLowerCase();
  const response = await fetch(`${bridge}/v1/gateway/list?provider=${provider}`);
  if (!response.ok) throw new Error(`The connector gateway answered ${response.status}.`);
  const listing = (await response.json()) as Listing;
  const mine = <T extends { provider: string }>(list: T[]) => list.find((c) => c.provider === provider);

  const connection = mine(listing.connections);
  if (connection) return { baseUrl: connection.gateway_base_url };
  const restricted = mine(listing.restricted);
  if (restricted)
    return { missing: `${door} is connected, but not to this Canary: ${restricted.access_reason}.`, link: restricted.manage_url };
  return { missing: `${door} isn't connected.`, link: mine(listing.available)?.setup_url ?? "https://fly.io/dashboard" };
}
