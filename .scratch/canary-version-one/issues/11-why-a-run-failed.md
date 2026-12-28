# 11: Why a Run failed

**What to build:** Each failed Run is filed under exactly one cause, so the Owner can see how it failed and not only that it did. Failures that are Canary's own fault are listed apart and left out of the score.

**Blocked by:** 06 (One Run, end to end, on the page)

**Status:** done

Done on 28 December 2026 with the fake Cage and fake connectors; nothing was spent and no Sprite was made. The order in which a cause is settled, and its known limits, are in spec.md under "6. It reads the failures". Notes for later tickets:

- Canary's own agent is asked only about a failed Run that changed nothing: refused or gave up. The rest is plain code (`src/perch/cause.ts`).
- Each table on the page now says "x of y runs passed", so that leaving "ours" out can be seen. Ticket 13 can replace it with Compared; once drill Runs are recorded they must be left out too.
- The reason beside a Run that is ours can hold what the agent or the Cage printed, and it is on the front page. Ticket 18 has to leave it out for a private repository.

- [x] Every failed Run has exactly one cause: refused, gave up, wrong fix, broke something, ran out, or ours
- [x] "Ran out" and "broke something" are decided from the Run's own facts, not by a model
- [x] "Ours" is decided from evidence of the environment failing, not by a model
- [x] Canary's own agent decides only between the causes that need reading the transcript
- [x] Runs marked "ours" are excluded from pass rates and shown in their own list
- [x] The cause is shown on the Run when it is opened
- [x] Tested through the HTTP surface with a fake Cage producing one Run of each cause
