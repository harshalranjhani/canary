# 18: Make public, and outcomes only

**What to build:** The Owner can publish their page with one switch and take it back with the same switch. If the repository is private, Visitors see the outcomes and never the code.

**Blocked by:** 13 (The page), 14 (The Owner's controls)

**Status:** ready-for-agent

- [ ] A new Canary's page is private
- [ ] The Owner can make it public and private again, by whatever way ticket 03 found
- [ ] For a public repository, Visitors see everything the Owner sees except the controls
- [ ] For a private repository, Visitors get the verdict, the chart, the grid and the causes, and no request text, transcript, diff or test output
- [ ] That limit is enforced where the response is built: the page service never returns those things, whatever is asked for
- [ ] The Owner still sees everything
- [ ] Tested through the HTTP surface by asking the page service directly for a private repository's Run evidence
