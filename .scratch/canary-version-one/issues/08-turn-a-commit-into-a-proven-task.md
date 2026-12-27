# 08: Turn a commit into a proven Task

**What to build:** A chosen commit becomes a Task (start state, request, check) and is proven fair before it is used: three times failing without the fix and three times passing with it, with no model involved. A Task that fails proof is rejected with the reason.

**Blocked by:** 06 (One Run, end to end, on the page), 07 (Candidates from a repository)

**Status:** ready-for-agent

- [ ] The Task's start state is the repository at the commit's parent
- [ ] The request is the commit message plus any linked issue or pull request text; a tidied version adds no hint about the fix and the original is kept beside it
- [ ] The check is the commit's test files copied over whatever the agent left, then the test command
- [ ] Proof runs three times in each state in the Cage, restoring before each
- [ ] A Task whose tests pass without the fix is rejected and says so
- [ ] A Task that is flaky is rejected and says how many times it passed
- [ ] Only proven Tasks can be scheduled
- [ ] Tested through the HTTP surface with one good commit, one whose tests pass without the fix, and one flaky
