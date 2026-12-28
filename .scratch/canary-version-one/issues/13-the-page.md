# 13: The page

**What to build:** The page a Visitor or the Owner opens: the canary and its sentence first, then the evidence, the Arms compared, and why it runs on Sprites. Understood in ten seconds, on a phone or a desktop.

**Blocked by:** 11 (Why a Run failed), 12 (The verdict)

**Status:** done

Done on 28 December 2026 with the fake Cage and fake connectors; nothing was spent and no Sprite was made. What was decided while building is in spec.md under "The page". Notes for later tickets:

- Until ticket 10 stores Nights, a Run's Night is the UTC date it began (`nightOf` in `src/perch/records.ts`), and the plan is taken to be every Task once a Night. Ticket 10 should replace both, and pass the backfill to the verdict.
- The budget is `CANARY_BUDGET` in dollars, $5 if not set. The page shows it; nothing enforces it yet (tickets 10 and 14).
- The Arms are given to `startPerch`. `main.ts` still gives only Current; Previous and Cheapest are to be added.
- Room for the one button is the empty `.action` on the first screen (ticket 17). No drill Run is recorded yet; when they are, the verdict, the grid and Compared must leave them out.
- Under 12 Runs a Night for each Arm, a fall from 80% to 60% can't be confirmed within the seven Nights compared, and the page says so.
- Not on the page: the spec's quieter signals as bands (turns, tokens, size of the diff, refusals, give-ups). No ticket asks for them.
- The Sprites table's rows on the schedule, the one script and Docker describe the design; tickets 10 and 16 have to make the first two true. Docker images can't be downloaded under the Cage's present network.

- [x] The first screen holds only the canary, the one sentence and the space for one button
- [x] The canary is drawn on a perch with no cage around it and has three states: Singing, Quiet, Asleep
- [x] Below: pass rate by Night per Arm with the Baseline as a band, and the grid of Tasks by Night
- [x] Clicking a square opens the Run in a side drawer with its request, transcript, diff, test output and cause
- [x] Compared shows pass rate, median time and median cost, each Arm shown as what it is with its Door; the word "arm" does not appear
- [x] The closing block has the Sprites table, what is measured, which Door, tonight's budget and the Nights-to-confirm figure
- [x] Near-monochrome with canary yellow as the only accent, one typeface, light and dark by system setting
- [x] The first screen works fully on a phone; the grid may scroll sideways there
- [x] No framework and no build step
