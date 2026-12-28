import { spriteEnv } from "./sprite-env.ts";

/** Whether the page is open to Visitors, and what the Fly CLI calls the Perch that serves it. */
export type Sharing = { isPublic: boolean; address: string; perch: string; organisation: string };

/** Read from the platform each time, so Canary has no copy that could differ. Nothing on a Sprite can change it. */
export interface PageSharing {
  read(): Promise<Sharing>;
}

export const spriteSharing: PageSharing = {
  async read() {
    const { exposure, public_url: address } = JSON.parse(await spriteEnv("services", "get", "http")).service;
    // As in https://http--canary-perch--default--ada.sprites.app: service, Sprite, cluster, organisation.
    const [, perch, organisation] = address.match(/^https:\/\/http--(.+)--[^.]+?--([^.]+)\.sprites\.app/) ?? [];
    if (!perch) throw new Error(`The page has an address of another form: ${address}`);
    return { isPublic: exposure === "public", address, perch, organisation };
  },
};
