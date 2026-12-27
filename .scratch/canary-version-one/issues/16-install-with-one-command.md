# 16: Install with one command

**What to build:** A new Owner runs one script from their machine and has their own Canary: two Sprites in their own organisation, wired together, with the address of the setup screen printed at the end. Running it again updates Canary without disturbing the measurements.

**Blocked by:** 02 (Prove the Perch can drive the Cage), 03 (Prove a public page beside a private Owner service), 15 (Setup)

**Status:** ready-for-agent

- [ ] The script checks for the Fly CLI, a login and room for two Sprites before it creates anything
- [ ] It creates the Perch and the Cage with their labels, the grants between them, the two services and the nightly schedule
- [ ] It ends by printing the address of the setup screen
- [ ] Running it again updates Canary's own code and leaves the Cage's checkpoint untouched
- [ ] The page shows "Get your own Canary" to Visitors, opening a panel with the install command and a copy button
- [ ] The script has been run once on an organisation that has never seen Canary, with only the dashboard step left to the Owner
- [ ] spec.md's item 10 is marked proven or failed, with the date
