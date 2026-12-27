# 11: Why a Run failed

**What to build:** Each failed Run is filed under exactly one cause, so the Owner can see how it failed and not only that it did. Failures that are Canary's own fault are listed apart and left out of the score.

**Blocked by:** 06 (One Run, end to end, on the page)

**Status:** ready-for-agent

- [ ] Every failed Run has exactly one cause: refused, gave up, wrong fix, broke something, ran out, or ours
- [ ] "Ran out" and "broke something" are decided from the Run's own facts, not by a model
- [ ] "Ours" is decided from evidence of the environment failing, not by a model
- [ ] Canary's own agent decides only between the causes that need reading the transcript
- [ ] Runs marked "ours" are excluded from pass rates and shown in their own list
- [ ] The cause is shown on the Run when it is opened
- [ ] Tested through the HTTP surface with a fake Cage producing one Run of each cause
