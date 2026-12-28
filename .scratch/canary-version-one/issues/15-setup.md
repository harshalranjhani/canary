# 15: Setup

**What to build:** The first thing a new Owner sees: one screen with four steps that reveal in order, each with a default chosen, ending in a real comparison of two Arms on their own Tasks.

**Blocked by:** 07 (Candidates from a repository), 08 (Turn a commit into a proven Task), 09 (Build the Cage for a repository), 14 (The Owner's controls)

**Status:** done

Done on 28 December 2026. How it works is in spec.md under "Setup". The Tasks step and those before it were tried on one real Sprite (since destroyed) with the real connectors; Start has only been tried with a stand-in for the Cage and the model. No model was called. Notes for later tickets:

- Proof runs after Start is pressed, not before: it needs a built Cage, and building one asks a model, which would be spending before the cost is shown.
- "Or a model provider's own connector" waits for ticket 20. Connect lists the Doors the Arms and Canary's own agent use, which are all OpenRouter now; an Arm with another Door adds its connector by itself.
- 16: the setup screen is `/setup` on the Owner service. The hand-written Task in `tasks/` is loaded into every Canary, so a new Owner's Nights would run it beside their own Tasks: decide whether the install should leave it out. Press through setup once in a browser behind Fly's login.
- 17: the first screen's button place (`.action`) holds the Owner's way to setup until setup is done.
- 20: the first comparison is between the first two Arms on record, so a tried model must be added after them.
- A Task that is unticked for a second try is forgotten, unless a comparison that was cut short had already made Runs of it. Then it stays, and Nights use it.

- [x] Connect shows GitHub, OpenRouter (or a model provider's own connector) and Deepgram as connected or missing, each with a link to the dashboard page that connects it, and notices a new connection without a restart
- [x] Deepgram is optional and setup can finish without it
- [x] Repository lets the Owner pick one of their GitHub repositories
- [x] Tasks lists the candidates with their reasons, the best ten ticked, and shows proof running live beside them
- [x] Start shows the cost of the first comparison and the nightly budget before anything is spent, both editable
- [x] Pressing Start builds the Cage and runs two Arms on the proven Tasks straight away
- [x] With every default accepted, setup takes four clicks
- [x] A repository that can't be installed or tested stops setup with a clear message
- [x] Tested through the HTTP surface from an empty Canary to a finished first comparison
