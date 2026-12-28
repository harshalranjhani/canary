# 17: The drill

**What to build:** A button, "Make the model worse": Canary secretly swaps one Arm to a much weaker model and runs three quick Tasks live. The squares fill in, the rate falls out of the band, and the canary goes Quiet. Then the model is put back.

**Blocked by:** 13 (The page), 14 (The Owner's controls)

**Status:** ready-for-agent

Built on 28 December 2026 with the fake Cage and fake connectors, and tried on two real Sprites (since destroyed) with a script standing in for the coding agent. No model was called. How it works is in spec.md under "The drill". Notes for later tickets:

- 18: `/drill-runs/:id` shows a drill Run's request, transcript, diff and test output on the page service, as `/runs/:id` does. Outcomes-only has to cover both.
- 20: no weaker model has been called yet. Try one real drill, and put the cheapest model that fails the drill's Tasks first in `WEAKER_MODELS` (`src/perch/arms.ts`).
- Before making the page public: allow Visitors under "Your controls", and run one drill as the Owner so that there is a recording to replay.

- [x] The button is the primary action on the first screen
- [x] Three quick Tasks run on the weaker model, each in a restored Cage, and their squares appear live; the first within about twenty seconds
- [x] The canary goes Quiet when the rate leaves the band
- [x] The weaker model and its pinned upstream are a setting the Owner can change, never a frontier model
- [x] Afterwards the Arm's real model is restored, whether the drill finished or failed
- [x] Drill Runs are stored apart and never enter a Baseline, a verdict or the Compared table
- [x] Only one drill runs at a time
- [x] The Owner can always run it; Visitors only if the Owner allows, and then a limited number a day
- [x] When the limit or the budget is reached, a recorded replay plays instead and says that it is a replay
- [x] Tested through the HTTP surface with a fake Cage, including the limit and the replay
