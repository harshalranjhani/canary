# 06: One Run, end to end, on the page

**What to build:** A hand-written Task is attempted by one Arm in a Cage restored to its checkpoint, checked by its tests, stored, and shown on the page as one square that opens to the request, transcript, diff and test output. This is the walking skeleton: every later ticket adds to it. It also sets up the way Canary is tested: a Perch started with a fake Cage and fake connectors, driven by the requests a browser would make.

**Blocked by:** 02 (Prove the Perch can drive the Cage), 04 (Prove a coding agent runs unattended through a connector)

**Status:** ready-for-agent

- [ ] Asking for a Run restores the Cage first, every time
- [ ] The agent is started unattended with a limit on time and on turns, as a job that outlives the ten-minute exec limit
- [ ] The Task passes only if its target tests pass and every test that passed before still passes
- [ ] The Run's outcome, transcript, diff, test output, turns, tokens, seconds, cost and reported model id are stored
- [ ] The page shows the Run as a square coloured by outcome, and opening it shows its evidence
- [ ] A test drives this through the Perch's HTTP surface with a fake Cage and fake connectors, and uses a real temporary database
- [ ] The same flow works once against the real Cage, using the Current Arm from spec.md's "What our own Canary watches"; the measured tokens and cost of that Run replace the guess written there
