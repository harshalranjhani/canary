# 16: Install with one command

**What to build:** A new Owner runs one script from their machine and has their own Canary: two Sprites in their own organisation, wired together, with the address of the setup screen printed at the end. Running it again updates Canary without disturbing the measurements.

**Blocked by:** 02 (Prove the Perch can drive the Cage), 03 (Prove a public page beside a private Owner service), 15 (Setup)

**Status:** needs-human

Needs a Fly organisation that has never seen Canary, because the only one on this account, `personal`, already has the connectors connected.

Built on 28 December 2026. How it works is in spec.md under "Install". On real Sprites (since destroyed) in `personal` it was run from nothing, again after being cut short, and as an update. No model was called.

What the Owner has to do for the last two criteria:

1. Have a clean organisation, either way:
   - a second Fly account, whose own `personal` organisation is on the Free plan. This is the better trial, since the Free plan's limit of 3 Sprites hasn't been seen. Sign in with `fly auth login`;
   - or `fly orgs create <name>` on this account. Fly's pricing page says the Free plan is for the personal organisation only, so expect a paid plan.
2. Run `curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh`, with `CANARY_ORG=<slug>` before `sh` in the second case.
3. Open the address it prints and connect GitHub and OpenRouter from the links there, GitHub limited to the label `perch`. The screen should notice each by itself. Stop before Start, which spends money.
4. While there, press "Run now" and both "Save" buttons on the page (from ticket 14: they haven't been pressed through Fly's login). With no tasks yet, "Run now" should answer that there are none; a 403 means the browser's headers don't arrive as expected.
5. Mark item 10 in spec.md, with the date.

Notes for later tickets:

- An Owner's records now have to survive updates, and there is no migration: a new column in an existing table needs one.
- The Arms name Claude Code 2.1.286. A Cage made from a later Sprite image with another version is refused when it is built for a repository.

- [x] The script checks for the Fly CLI, a login and room for two Sprites before it creates anything
- [x] It creates the Perch and the Cage with their labels, the grants between them, the two services and the nightly schedule
- [x] It ends by printing the address of the setup screen
- [x] Running it again updates Canary's own code and leaves the Cage's checkpoint untouched
- [x] The page shows "Get your own Canary" to Visitors, opening a panel with the install command and a copy button
- [ ] The script has been run once on an organisation that has never seen Canary, with only the dashboard step left to the Owner
- [ ] spec.md's item 10 is marked proven or failed, with the date
