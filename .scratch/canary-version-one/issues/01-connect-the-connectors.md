# 01: Connect the connectors

**What to build:** The Owner connects GitHub, OpenRouter and Deepgram in the Fly dashboard, each with the Sprite name prefix `canary-` and no labels, so that Sprites in the organisation can call them with no key on the Sprite. Only the Owner can do this; an agent can list what is missing and give the setup links, nothing more.

**Blocked by:** None (can start immediately)

**Status:** done

Marked done on 28 December 2026 on the Owner's word that GitHub and OpenRouter are connected. Nothing has been checked from a Sprite: tickets 04 and 05 are the first to use the connectors and will show whether they reach a Sprite named `canary-…`. Deepgram was connected later the same day, also on the Owner's word; ticket 19 is its first use.

- [x] GitHub is connected with access to the repositories Canary will read
- [x] OpenRouter is connected (the default Door for every Arm and for Canary's own agent)
- [ ] The OpenRouter key is one made for Canary, with a spending limit of $3 set on the key itself (not confirmed by the Owner)
- [ ] Each connector's Sprite access is the name prefix `canary-`, with labels left empty (not confirmed; tickets 04 and 05 will show it)
- [x] Deepgram is connected, or the Owner has decided to ship without the Song (connected later on 28 December)
- [ ] A Sprite in the organisation lists all of them as connected (left to tickets 04 and 05)
- [x] spec.md records which connectors are connected and on what date
