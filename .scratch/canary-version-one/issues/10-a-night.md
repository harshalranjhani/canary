# 10: A Night

**What to build:** On a schedule, Canary runs every chosen Task through each Arm, within the nightly budget, and the results are there in the morning.

**Blocked by:** 08 (Turn a commit into a proven Task), 09 (Build the Cage for a repository)

**Status:** ready-for-agent

- [ ] A Night starts on the schedule at the Owner's chosen time and the Perch sleeps the rest of the time
- [ ] Each planned Task is attempted by each Arm, one after another (our own Canary has three)
- [ ] Planned Runs stay inside the nightly budget; Tasks rotate when not all fit, and the full set runs weekly
- [ ] A Run that hits its time or turn limit is stopped and the Night carries on
- [ ] A Night that is interrupted can be seen as incomplete and does not block the next one
- [ ] The Night, its plan and its Runs are stored and shown on the page as a new column
- [ ] Tested through the HTTP surface with a fake Cage, including a budget too small for every Task
