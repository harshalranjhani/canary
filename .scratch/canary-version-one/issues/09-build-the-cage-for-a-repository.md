# 09: Build the Cage for a repository

**What to build:** For a chosen repository, Canary works out how to install it and how to run its tests, tries both, records what worked, and checkpoints the Cage. That checkpoint is the one computer every Run starts from.

**Blocked by:** 06 (One Run, end to end, on the page)

**Status:** ready-for-agent

- [ ] Canary's own agent proposes install and test commands, runs them in the Cage, and keeps only what worked
- [ ] What worked is recorded for the repository and can be read back
- [ ] The Cage is checkpointed with the repository, its dependencies and the coding agent at a fixed version
- [ ] After the checkpoint the Cage's network is denied or limited to package registries
- [ ] A repository that can't be installed or tested gets a clear message saying which step failed
- [ ] A Run after the build starts from that checkpoint
