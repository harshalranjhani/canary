# 12: The verdict

**What to build:** From the Runs and a Baseline, Canary decides whether the canary is Singing, Quiet or Asleep, and writes the one sentence that says why.

**Blocked by:** 06 (One Run, end to end, on the page)

**Status:** done

Done on 28 December 2026: `verdict` in `src/perch/verdict.ts`, a pure function. Nothing calls it yet. Notes for later tickets:

- The caller gives each Run's Night as a date where the Owner is ("2026-12-30"), whether it was a drill, and the backfill's Runs apart from the Nights' (ticket 10 stores these). Ticket 13 shows the result.
- An Arm that improved, or a flipped Task without an overall drop, leaves the canary Singing, and the sentence says it. Quiet needs a drop, as docs/specs says.
- While the Baseline is still being gathered there is nothing to judge, so the canary is Asleep and the sentence says how many Nights are in.
- The Nights-to-confirm figure is the spec's own: about 80 Runs an Arm. Under 12 Runs a Night, that is more than the seven Nights being compared can hold.
- The whole pass rate is compared, as the spec says, so a Task added after the Baseline can move it by itself.

- [x] Asleep when there are no Runs yet to judge
- [x] Quiet only when the last seven Nights against the Baseline differ with p under 0.05 by Fisher's exact test and by at least 10 points
- [x] A Task that passed every time in the Baseline and now fails every time is flagged by name even when the overall rate hasn't moved
- [x] Singing otherwise, and an Arm that improved is reported as plainly as one that dropped
- [x] The Baseline is the first seven Nights or a backfill
- [x] "Ours" Runs and drill Runs never count
- [x] The number of Nights a change would take to confirm on the current plan is given
- [x] The sentence states what was found in plain words
- [x] Tested directly as a pure function with a table of cases, including the borderline ones
