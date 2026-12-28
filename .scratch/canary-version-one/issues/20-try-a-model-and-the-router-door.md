# 20: Try a model, and the router Door

**What to build:** The Owner picks any model their connectors offer and watches it run on their proven Tasks straight away, then sees it beside their other Arms. With the OpenRouter connector that is every model OpenRouter carries, each pinned to one upstream provider and labelled with its Door.

**Blocked by:** 17 (The drill)

**Status:** in-progress

Built on 28 December 2026 and tried for real on two Sprites (since destroyed), for $0.025 of model calls. How it works, and what each model did, is in spec.md under "Try a model". The direct Door was tested with a fake Anthropic connector only, because none is connected on the account.

- [x] The Owner sees the models their connectors offer and picks one
- [x] The cost is shown before it runs and counts against the budget
- [x] It runs on the proven Tasks at once, each in a restored Cage, with squares appearing live
- [x] The model joins the Compared table with its Door shown
- [x] A router Arm is always pinned; a request the router can't serve from the pinned upstream fails as "ours"
- [x] The upstream provider and model id each response reports are stored with the Run, and a change in either is shown on the page
- [x] A router Arm is shown with its Door, for example "via OpenRouter", and its Baseline is its own earlier Runs
- [x] The Owner picks the upstream provider a tried model is pinned to, with a sensible default
- [x] A model reached through a provider's own connector, if one is connected, is shown as a separate Arm with the direct Door
- [x] Tested through the HTTP surface, including a fake gateway that answers from a different upstream
