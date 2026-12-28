# 18: Make public, and outcomes only

**What to build:** The Owner can publish their page with one switch and take it back with the same switch. If the repository is private, Visitors see the outcomes and never the code.

**Blocked by:** 13 (The page), 14 (The Owner's controls)

**Status:** ready-for-agent

Built on 28 December 2026. How it works is in spec.md under "What a Visitor can see". Notes for later tickets:

- The spec settles the "switch" as a command the Owner runs, since nothing on a Sprite can change it. The control shows the one that applies now.
- 16: the page's service has to be named `http`. Don't pass `--url-auth` when updating, so that the Owner's choice stands. The copy button (`copied` in `src/page/page.ts`) can be used for the install command.
- 20: anything new the page service shows has to be read through `asVisitorsSee` (`src/perch/outcomes.ts`).

- [ ] A new Canary's page is private
- [ ] The Owner can make it public and private again, by whatever way ticket 03 found
- [ ] For a public repository, Visitors see everything the Owner sees except the controls
- [ ] For a private repository, Visitors get the verdict, the chart, the grid and the causes, and no request text, transcript, diff or test output
- [ ] That limit is enforced where the response is built: the page service never returns those things, whatever is asked for
- [ ] The Owner still sees everything
- [ ] Tested through the HTTP surface by asking the page service directly for a private repository's Run evidence
