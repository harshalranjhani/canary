# 02: Prove the Perch can drive the Cage

**What to build:** On two real Sprites, show that a Perch can checkpoint, restore and run commands in a Cage using label-based grants and no API token, and that a job started in the Cage keeps running after the command that started it has returned. Write what was found into spec.md. This is a proof, not product code: anything created is removed afterwards unless a later ticket needs it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] From inside the Perch, a command runs in the Cage and its output and exit status come back
- [ ] From inside the Perch, the Cage is checkpointed, changed, and restored; the change is gone and the time taken is noted
- [ ] A job started in the Cage runs for longer than the Cage's idle timeout with no connection open, under a keep-awake hold, and its result file can be read afterwards
- [ ] What happens to a keep-awake hold and to running jobs across a restore is noted
- [ ] The same grants reach a second Sprite carrying the Cage label without being recreated
- [ ] spec.md's "What must be proven first" item 2 is marked proven or failed, with the findings and the date
