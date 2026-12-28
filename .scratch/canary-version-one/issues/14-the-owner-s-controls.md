# 14: The Owner's controls

**What to build:** Behind Fly's own login, the Owner sees the same page with controls added: run now, and change the nightly budget and run time. A Visitor cannot reach any of it.

**Blocked by:** 03 (Prove a public page beside a private Owner service), 06 (One Run, end to end, on the page)

**Status:** done

Done on 28 December 2026. How it works is in spec.md under "The Owner's controls". Tried on one real Sprite (since destroyed) with no Cage, so no model was called. Notes for later tickets:

- The run time is kept by the schedule alone, not in the `settings` table as the spec first had it. `settings` holds a name and a value for each thing the Owner changed; so far only the budget.
- `POST /runs` on the Owner service is "Run now" and starts a whole Night. The "Run now" beside each Task is gone, as ticket 06 planned.
- Every action on the Owner service must be wrapped in `ownersOwn` (`src/perch/perch.ts`), which refuses requests from other sites' pages.
- 16: press "Run now" and both "Save" buttons once in a browser through Fly's login. That a browser's headers arrive as expected behind Fly's proxy hasn't been seen yet; if they didn't, the buttons would answer 403.

- [x] The Perch runs a page service and an Owner service
- [x] The Owner service is only reachable after Fly login; Canary itself stores no passwords or sessions
- [x] Run now starts a Night's worth of Runs at once
- [x] The budget and the run time can be changed and take effect from the next Night
- [x] No action of the Owner service can be performed through the page service
- [x] Tested through the HTTP surface, including that the page service refuses Owner actions
