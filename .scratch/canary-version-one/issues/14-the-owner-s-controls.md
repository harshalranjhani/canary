# 14: The Owner's controls

**What to build:** Behind Fly's own login, the Owner sees the same page with controls added: run now, and change the nightly budget and run time. A Visitor cannot reach any of it.

**Blocked by:** 03 (Prove a public page beside a private Owner service), 06 (One Run, end to end, on the page)

**Status:** ready-for-agent

- [ ] The Perch runs a page service and an Owner service
- [ ] The Owner service is only reachable after Fly login; Canary itself stores no passwords or sessions
- [ ] Run now starts a Night's worth of Runs at once
- [ ] The budget and the run time can be changed and take effect from the next Night
- [ ] No action of the Owner service can be performed through the page service
- [ ] Tested through the HTTP surface, including that the page service refuses Owner actions
