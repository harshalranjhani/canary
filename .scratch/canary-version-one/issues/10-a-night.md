# 10: A Night

**What to build:** On a schedule, Canary runs every chosen Task through each Arm, within the nightly budget, and the results are there in the morning.

**Blocked by:** 08 (Turn a commit into a proven Task), 09 (Build the Cage for a repository)

**Status:** done

Done on 28 December 2026. How it works is in spec.md under "5. Every night it runs". Tried on two real Sprites (since destroyed) with a script standing in for the coding agent, so no model was called: the schedule woke the sleeping Perch, three Runs were made, and it went back to sleep. Notes for later tickets:

- 14: `POST /nights` on the Owner service starts a Night; "Run now" can use it. It answers 503, not 409, while the Cage is in use, because the schedule's `curl` asks again only then. From inside the Perch, `sprite-env automation update canary-night --cron ...` changes the time and keeps the time zone. The budget still comes from `CANARY_BUDGET`; there is no `settings` table yet.
- 15: an Arm's `guessedCost` ($0.01) is what a Run is expected to cost before any have been made.
- 16 (done: `scripts/install.sh` does it, and replaced `scripts/schedule-nights.sh`): make the schedule before the services start, since the Perch reads the time zone from the schedule at its start. `runs` has two new columns and there is no migration, so records from before this ticket can't be used; no Canary is installed yet.
- 17: drill Runs need marking apart; no Run is marked as one yet.
- "The full set runs weekly" is kept by taking turns inside the budget, never by a weekly Night that goes over it.
- Two Nights that begin on the same day share a column. That can happen when the run time is close to midnight and the Cage was in use.

- [x] A Night starts on the schedule at the Owner's chosen time and the Perch sleeps the rest of the time
- [x] Each planned Task is attempted by each Arm, one after another (our own Canary has three)
- [x] Planned Runs stay inside the nightly budget; Tasks rotate when not all fit, and the full set runs weekly
- [x] A Run that hits its time or turn limit is stopped and the Night carries on
- [x] A Night that is interrupted can be seen as incomplete and does not block the next one
- [x] The Night, its plan and its Runs are stored and shown on the page as a new column
- [x] Tested through the HTTP surface with a fake Cage, including a budget too small for every Task
