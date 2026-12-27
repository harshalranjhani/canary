# 04: Prove a coding agent runs unattended through a connector

**What to build:** In a real Cage with its network denied, show Claude Code completing a small coding job with no key on the Sprite, its requests going through the model connector, and its turns, tokens and cost readable afterwards. If it cannot be made to work, say so plainly: the Bare Arm then becomes version one.

**Blocked by:** 01 (Connect the connectors)

**Status:** ready-for-agent

- [ ] Claude Code, pointed at the connector's gateway, completes a small job unattended with no real key present
- [ ] The same job completes with the Cage's network denied, or the hosts it must be allowed are listed
- [ ] Turns, tokens, cost and the model id the API reported are read from the agent's output
- [ ] The Cage has no GitHub connector and a request to GitHub from it fails
- [ ] The exact settings that made it work are recorded so a later ticket can reuse them
- [ ] spec.md's items 1, 3, 4 and 5 are marked proven or failed, with the findings and the date; if item 1 failed, the spec says the Bare Arm is version one
