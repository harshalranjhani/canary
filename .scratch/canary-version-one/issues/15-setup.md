# 15: Setup

**What to build:** The first thing a new Owner sees: one screen with four steps that reveal in order, each with a default chosen, ending in a real comparison of two Arms on their own Tasks.

**Blocked by:** 07 (Candidates from a repository), 08 (Turn a commit into a proven Task), 09 (Build the Cage for a repository), 14 (The Owner's controls)

**Status:** ready-for-agent

- [ ] Connect shows GitHub, OpenRouter (or a model provider's own connector) and Deepgram as connected or missing, each with a link to the dashboard page that connects it, and notices a new connection without a restart
- [ ] Deepgram is optional and setup can finish without it
- [ ] Repository lets the Owner pick one of their GitHub repositories
- [ ] Tasks lists the candidates with their reasons, the best ten ticked, and shows proof running live beside them
- [ ] Start shows the cost of the first comparison and the nightly budget before anything is spent, both editable
- [ ] Pressing Start builds the Cage and runs two Arms on the proven Tasks straight away
- [ ] With every default accepted, setup takes four clicks
- [ ] A repository that can't be installed or tested stops setup with a clear message
- [ ] Tested through the HTTP surface from an empty Canary to a finished first comparison
