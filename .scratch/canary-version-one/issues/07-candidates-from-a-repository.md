# 07: Candidates from a repository

**What to build:** Given one of the Owner's repositories, Canary lists the commits that would make good Tasks, each with a one-line reason, and marks the best ten.

**Blocked by:** 05 (Prove repository contents through the GitHub connector), 06 (One Run, end to end, on the page)

**Status:** done

Done on 28 December 2026. Notes for later tickets:

- The Owner names a repository on their copy of the page, and `GET /candidates?repository=owner/name` on the Owner service answers with the list. Nothing is stored: each visit reads the last 300 commits again, one request per commit. Ticket 15 replaces the typed name with a picker.
- The choice is made by plain rules, with no model.
- The spec wins over this ticket in two places: exactly 200 changed lines is too big ("under 200"), and a vague message is only saved by an issue or pull request that itself says what was wanted.
- It has not been tried against real GitHub, only a stand-in for it with a real git repository behind it. It uses the requests proven in ticket 05.
- `src/perch/testing/repository.ts` makes that repository from a list of commits; ticket 08 can add to it.

- [x] Only commits that changed at least one test file and at least one non-test file are listed
- [x] Commits over the size limits (200 changed lines outside tests, 8 files) are left out
- [x] Commits whose message doesn't say what was wanted, and that link to no issue or pull request, are left out
- [x] Each candidate has a one-line reason
- [x] The best ten are marked, and the Owner can see the list through the Perch
- [x] A repository with no good candidates gets a clear message rather than an empty list
- [x] Tested through the HTTP surface with a small repository made for the test
