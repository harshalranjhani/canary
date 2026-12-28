# 04: Prove a coding agent runs unattended through a connector

**What to build:** In a real Cage with its network denied, show Claude Code completing a small coding job with no key on the Sprite, its requests going through the OpenRouter connector pinned to one upstream provider, and its turns, tokens and cost readable afterwards. If Claude Code cannot be made to work through OpenRouter, try Codex the same way. If neither works, say so plainly: the Bare Arm then becomes version one.

**Blocked by:** 01 (Connect the connectors)

**Status:** done

Done on 28 December 2026. Claude Code works through the OpenRouter connector and is the agent version one ships with. The settings, measurements and limits are in spec.md under "Items 1, 3, 4, 5 and 11". Real model calls cost $0.0027 in all.

For the Owner, before any ticket that needs GitHub or Deepgram on a Sprite named `canary-…`: both connectors are limited to the *name prefix* `perch`, not the *label* `perch`, so such a Sprite is refused. In the Fly dashboard, clear the name prefix and enter `perch` as a label. The OpenRouter key's limit is $5 a month, resetting on 1 January 2027, not $3 in total; lower it or say that $5 is fine.

- [x] Claude Code, pointed at the OpenRouter connector's gateway, completes a small job unattended with no real key present; or it is shown not to, and Codex is tried the same way
- [x] A request through the connector names one upstream provider with fallbacks off, fails rather than being answered elsewhere when that upstream can't serve it, and the response reports which upstream answered
- [x] The same job completes with the Cage's network denied, or the hosts it must be allowed are listed
- [x] Turns, tokens, cost, and the model id and upstream provider the API reported are read from the agent's output
- [x] The Cage has no GitHub connector and a request to GitHub from it fails
- [x] The model is `deepseek/deepseek-v4.1-flash-1214` pinned to the upstream spec.md names for the Current Arm; if that upstream can't be pinned, another serving both snapshots at one quantization is chosen and spec.md is updated
- [x] The exact settings that made it work are recorded so a later ticket can reuse them
- [x] spec.md's items 1, 3, 4, 5 and 11 are marked proven or failed, with the findings and the date; the spec says which agent version one ships with, or that the Bare Arm is version one
