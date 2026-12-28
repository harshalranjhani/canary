# 08: Turn a commit into a proven Task

**What to build:** A chosen commit becomes a Task (start state, request, check) and is proven fair before it is used: three times failing without the fix and three times passing with it, with no model involved. A Task that fails proof is rejected with the reason.

**Blocked by:** 06 (One Run, end to end, on the page), 07 (Candidates from a repository)

**Status:** done

Done on 28 December 2026. How it works is in spec.md under "2. It turns a commit into a task" and "3. It proves the task is fair before using it". Tried on two real Sprites (since destroyed) with `harshalranjhani/paste` and no model call: one commit was proven in 130 s, and one that changed no tests was rejected in 169 s. No Run of such a Task has been made with a real agent yet. Notes for later tickets:

- 10: `records.tasks()` gives only Tasks that Runs can be made of: the proven ones and the hand-written ones. A Task made from a commit carries its own `checkpoint`.
- 11: when the check of such a Task fails, all the tests ran together, so it is filed as "wrong fix" with a note, never as "broke something".
- 15: one commit is proven at a time, and a second request is refused while the Cage is busy. Proving the ticked ten needs a queue. The page says only that a proof is under way, not how far it is.
- 18: an opened Run also shows the request as it was written, which a private repository's public page must not. A Task's title is the first line of its request, and it is on the front page.
- `paste` has no candidate at all: 14 of its 16 commits are over the size limits. The demo needs another repository, or other limits.

- [x] The Task's start state is the repository at the commit's parent
- [x] The request is the commit message plus any linked issue or pull request text; a tidied version adds no hint about the fix and the original is kept beside it
- [x] The check is the commit's test files copied over whatever the agent left, then the test command
- [x] Proof runs three times in each state in the Cage, restoring before each
- [x] A Task whose tests pass without the fix is rejected and says so
- [x] A Task that is flaky is rejected and says how many times it passed
- [x] Only proven Tasks can be scheduled
- [x] Tested through the HTTP surface with one good commit, one whose tests pass without the fix, and one flaky
