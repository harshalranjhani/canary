# 07: Candidates from a repository

**What to build:** Given one of the Owner's repositories, Canary lists the commits that would make good Tasks, each with a one-line reason, and marks the best ten.

**Blocked by:** 05 (Prove repository contents through the GitHub connector), 06 (One Run, end to end, on the page)

**Status:** ready-for-agent

- [ ] Only commits that changed at least one test file and at least one non-test file are listed
- [ ] Commits over the size limits (200 changed lines outside tests, 8 files) are left out
- [ ] Commits whose message doesn't say what was wanted, and that link to no issue or pull request, are left out
- [ ] Each candidate has a one-line reason
- [ ] The best ten are marked, and the Owner can see the list through the Perch
- [ ] A repository with no good candidates gets a clear message rather than an empty list
- [ ] Tested through the HTTP surface with a small repository made for the test
