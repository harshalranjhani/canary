# 04: Prove a coding agent runs unattended through a connector

**What to build:** In a real Cage with its network denied, show Claude Code completing a small coding job with no key on the Sprite, its requests going through the OpenRouter connector pinned to one upstream provider, and its turns, tokens and cost readable afterwards. If Claude Code cannot be made to work through OpenRouter, try Codex the same way. If neither works, say so plainly: the Bare Arm then becomes version one.

**Blocked by:** 01 (Connect the connectors)

**Status:** needs-human

The Cage can reach GitHub: the GitHub connector is open to every Sprite, and only the Owner can limit it, in the dashboard.

Needed from the Owner before this ticket can run (each connector is under Sprites, Connectors in the Fly dashboard):

1. **GitHub**: turn off access for all Sprites and allow only the label `perch`. The name prefix `canary-` is not enough, because the Cage's name starts with it too.
2. **Deepgram**: the same, since the Cage may hold only the connector for the model under test.

Worth doing at the same time, but not blocking:

1. **OpenRouter**: limit it to the name prefix `canary-`. It works as it is, so this can wait.
2. **The OpenRouter key's limit**: it is $5 a month and resets on 1 January 2027, not $3 in total. Lower it, or say that $5 is fine.

Once GitHub and Deepgram are limited, any Sprite that needs GitHub or Deepgram must carry the label `perch`, including the ones made for tickets 05 and 19.

Checked on 28 December 2026 from a Sprite named `canary-t04-cage` with only the label `t04`, now destroyed: the connector list showed GitHub, OpenRouter and Deepgram all with `allow_all: true`, and GitHub answered `GET /user` with 200. The GitHub connector's scopes are `read:org,repo`, which can write. No agent was started, because one running with permissions off could have reached the Owner's repositories. No model call was made and nothing was spent.

- [ ] Claude Code, pointed at the OpenRouter connector's gateway, completes a small job unattended with no real key present; or it is shown not to, and Codex is tried the same way
- [ ] A request through the connector names one upstream provider with fallbacks off, fails rather than being answered elsewhere when that upstream can't serve it, and the response reports which upstream answered
- [ ] The same job completes with the Cage's network denied, or the hosts it must be allowed are listed
- [ ] Turns, tokens, cost, and the model id and upstream provider the API reported are read from the agent's output
- [ ] The Cage has no GitHub connector and a request to GitHub from it fails
- [ ] The model is `deepseek/deepseek-v4.1-flash-1214` pinned to the upstream spec.md names for the Current Arm; if that upstream can't be pinned, another serving both snapshots at one quantization is chosen and spec.md is updated
- [ ] The exact settings that made it work are recorded so a later ticket can reuse them
- [ ] spec.md's items 1, 3, 4, 5 and 11 are marked proven or failed, with the findings and the date; the spec says which agent version one ships with, or that the Bare Arm is version one
