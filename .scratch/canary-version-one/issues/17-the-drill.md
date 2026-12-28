# 17: The drill

**What to build:** A button, "Make the model worse": Canary secretly swaps one Arm to a much weaker model and runs three quick Tasks live. The squares fill in, the rate falls out of the band, and the canary goes Quiet. Then the model is put back.

**Blocked by:** 13 (The page), 14 (The Owner's controls)

**Status:** ready-for-agent

- [ ] The button is the primary action on the first screen
- [ ] Three quick Tasks run on the weaker model, each in a restored Cage, and their squares appear live; the first within about twenty seconds
- [ ] The canary goes Quiet when the rate leaves the band
- [ ] The weaker model and its pinned upstream are a setting the Owner can change, never a frontier model
- [ ] Afterwards the Arm's real model is restored, whether the drill finished or failed
- [ ] Drill Runs are stored apart and never enter a Baseline, a verdict or the Compared table
- [ ] Only one drill runs at a time
- [ ] The Owner can always run it; Visitors only if the Owner allows, and then a limited number a day
- [ ] When the limit or the budget is reached, a recorded replay plays instead and says that it is a replay
- [ ] Tested through the HTTP surface with a fake Cage, including the limit and the replay
