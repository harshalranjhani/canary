# 05: Prove repository contents through the GitHub connector

**What to build:** From a real Perch, fetch what a Task needs from one of the Owner's repositories through the GitHub connector: the list of recent commits with the files each changed, the tree at a commit's parent, and the commit's patch. Find out whether the tarball redirect works or the tree must be read through the API.

**Blocked by:** 01 (Connect the connectors)

**Status:** ready-for-agent

- [ ] Recent commits and the files each changed are listed for a private repository
- [ ] The full tree at a commit's parent is obtained, by tarball or through the API, and which one worked is recorded
- [ ] A commit's patch is obtained
- [ ] Linked issue or pull request text for a commit is obtained where one exists
- [ ] A way to hand the tree to the Cage without giving the Cage GitHub is shown working
- [ ] spec.md's item 6 is marked proven or failed, with the findings and the date
