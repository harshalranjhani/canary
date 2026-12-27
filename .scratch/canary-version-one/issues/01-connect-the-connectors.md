# 01: Connect the connectors

**What to build:** The Owner connects GitHub, a model provider and Deepgram in the Fly dashboard, so that Sprites in the organisation can call them with no key on the Sprite. Only the Owner can do this; an agent can list what is missing and give the setup links, nothing more.

**Blocked by:** None (can start immediately)

**Status:** needs-human

- [ ] GitHub is connected with access to the repositories Canary will read
- [ ] At least one model provider is connected (Anthropic or Claude linked billing for the default Arms)
- [ ] Deepgram is connected, or the Owner has decided to ship without the Song
- [ ] A Sprite in the organisation lists all of them as connected
- [ ] spec.md records which connectors are connected and on what date
