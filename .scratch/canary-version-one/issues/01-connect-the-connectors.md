# 01: Connect the connectors

**What to build:** The Owner connects GitHub, OpenRouter and Deepgram in the Fly dashboard, each with the Sprite name prefix `canary-` and no labels, so that Sprites in the organisation can call them with no key on the Sprite. Only the Owner can do this; an agent can list what is missing and give the setup links, nothing more.

**Blocked by:** None (can start immediately)

**Status:** needs-human

- [ ] GitHub is connected with access to the repositories Canary will read
- [ ] OpenRouter is connected (the default Door for every Arm and for Canary's own agent)
- [ ] The OpenRouter key is one made for Canary, with a spending limit of $3 set on the key itself
- [ ] Each connector's Sprite access is the name prefix `canary-`, with labels left empty
- [ ] Deepgram is connected, or the Owner has decided to ship without the Song
- [ ] A Sprite in the organisation lists all of them as connected
- [ ] spec.md records which connectors are connected and on what date
