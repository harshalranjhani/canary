# 09: Build the Cage for a repository

**What to build:** For a chosen repository, Canary works out how to install it and how to run its tests, tries both, records what worked, and checkpoints the Cage. That checkpoint is the one computer every Run starts from.

**Blocked by:** 06 (One Run, end to end, on the page)

**Status:** done

Done on 28 December 2026. Built for real on two Sprites (since destroyed) with `harshalranjhani/paste`; what was found is in spec.md under "4. It builds the cage once" and "The cage's network". No model was called: on the Sprites a stand-in gave the commands, as the fake gateway does in the tests, so what the real model proposes hasn't been seen yet. Notes for later tickets:

- 08: a Task from a repository sets `repository`, and its Runs then start from that repository's checkpoint. The test command is proven for the whole suite only; `go test ./...` can't take the path of a test file after it.
- 16: the install sets the Cage's network policy from `src/cage/network.json` before the first checkpoint. Nothing inside a Canary can change it, and a build refuses a Cage that can reach more.
- `alfred-workflows` can't be tested in the Cage: three of its four test scripts run a macOS program.

- [x] Canary's own agent proposes install and test commands, runs them in the Cage, and keeps only what worked
- [x] What worked is recorded for the repository and can be read back
- [x] The Cage is checkpointed with the repository, its dependencies and the coding agent at a fixed version
- [x] After the checkpoint the Cage's network is denied or limited to package registries
- [x] A repository that can't be installed or tested gets a clear message saying which step failed
- [x] A Run after the build starts from that checkpoint
