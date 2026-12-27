# 12: The verdict

**What to build:** From the Runs and a Baseline, Canary decides whether the canary is Singing, Quiet or Asleep, and writes the one sentence that says why.

**Blocked by:** 06 (One Run, end to end, on the page)

**Status:** ready-for-agent

- [ ] Asleep when there are no Runs yet to judge
- [ ] Quiet only when the last seven Nights against the Baseline differ with p under 0.05 by Fisher's exact test and by at least 10 points
- [ ] A Task that passed every time in the Baseline and now fails every time is flagged by name even when the overall rate hasn't moved
- [ ] Singing otherwise, and an Arm that improved is reported as plainly as one that dropped
- [ ] The Baseline is the first seven Nights or a backfill
- [ ] "Ours" Runs and drill Runs never count
- [ ] The number of Nights a change would take to confirm on the current plan is given
- [ ] The sentence states what was found in plain words
- [ ] Tested directly as a pure function with a table of cases, including the borderline ones
