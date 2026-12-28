# 18: Make public, and outcomes only

**What to build:** The Owner can publish their page with one switch and take it back with the same switch. If the repository is private, Visitors see the outcomes and never the code.

**Blocked by:** 13 (The page), 14 (The Owner's controls)

**Status:** done

Built on 28 December 2026. How it works is in spec.md under "What a Visitor can see". Notes for later tickets:

- The spec settles the "switch" as a command the Owner runs, since nothing on a Sprite can change it. The control shows the one that applies now.
- The page's service has to be named `http`, as the install names it.
- 20: anything new the page service shows has to be read through `asVisitorsSee` (`src/perch/outcomes.ts`).

- [x] A new Canary's page is private
- [x] The Owner can make it public and private again, by whatever way ticket 03 found
- [x] For a public repository, Visitors see everything the Owner sees except the controls
- [x] For a private repository, Visitors get the verdict, the chart, the grid and the causes, and no request text, transcript, diff or test output
- [x] That limit is enforced where the response is built: the page service never returns those things, whatever is asked for
- [x] The Owner still sees everything
- [x] Tested through the HTTP surface by asking the page service directly for a private repository's Run evidence
