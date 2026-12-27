# 03: Prove a public page beside a private Owner service

**What to build:** On a real Sprite, show one Perch serving two HTTP services: one that anyone can reach and one that only the Owner can, behind Fly's own login. Find out how the page service is switched between private and public, given that nothing inside the Sprite may do it, and write the answer into spec.md.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Two services run on one Sprite, each with its own address
- [ ] With no login, the public one answers and the private one refuses
- [ ] After Fly login as the Owner, the private one answers
- [ ] The way to switch a service between private and public is written down, including who or what is able to do it
- [ ] A recommendation is recorded for how the Owner's "Make public" control will work, or that it must be a command the Owner runs
- [ ] spec.md's item 9 is marked proven or failed, with the findings and the date
