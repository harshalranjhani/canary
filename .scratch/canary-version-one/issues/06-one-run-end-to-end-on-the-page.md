# 06: One Run, end to end, on the page

**What to build:** A hand-written Task is attempted by one Arm in a Cage restored to its checkpoint, checked by its tests, stored, and shown on the page as one square that opens to the request, transcript, diff and test output. This is the walking skeleton: every later ticket adds to it. It also sets up the way Canary is tested: a Perch started with a fake Cage and fake connectors, driven by the requests a browser would make.

**Blocked by:** 02 (Prove the Perch can drive the Cage), 04 (Prove a coding agent runs unattended through a connector)

**Status:** done

Done on 28 December 2026. Two real Runs passed on real Sprites (since destroyed) for $0.0038 in all. The measurements are in spec.md under "What our own Canary watches" and "Item 2". Notes for later tickets:

- The Task is hand-written and very small (`tasks/durations-with-days`), so the measured cost is a floor. A Task from a real repository is still to be run (item 8 in spec.md).
- The check also puts back the older test files named in `passedBefore`, not only the commit's, because an agent could otherwise delete or skip them and pass.
- A Run is filed as "ours" only when the environment failed or something other than the Arm answered. The other causes are ticket 11's.
- The Owner's copy of the page has a "Run now" button per Task, as the way to ask for a Run. Ticket 14 replaces it with the real controls.

- [x] Asking for a Run restores the Cage first, every time
- [x] The agent is started unattended with a limit on time and on turns, as a job that outlives the ten-minute exec limit
- [x] The Task passes only if its target tests pass and every test that passed before still passes
- [x] The Run's outcome, transcript, diff, test output, turns, tokens, seconds, cost and reported model id are stored
- [x] The page shows the Run as a square coloured by outcome, and opening it shows its evidence
- [x] A test drives this through the Perch's HTTP surface with a fake Cage and fake connectors, and uses a real temporary database
- [x] The same flow works once against the real Cage, using the Current Arm from spec.md's "What our own Canary watches"; the measured tokens and cost of that Run replace the guess written there
