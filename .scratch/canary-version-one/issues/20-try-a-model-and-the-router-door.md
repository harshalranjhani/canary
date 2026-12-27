# 20: Try a model, and the router Door

**What to build:** The Owner picks any model their connectors offer and watches it run on their proven Tasks straight away, then sees it beside their other Arms. That includes models reached through a router such as OpenRouter, connected with Fly's Custom API connector, as long as the route is pinned and labelled.

**Blocked by:** 17 (The drill)

**Status:** ready-for-agent

- [ ] The Owner sees the models their connectors offer and picks one
- [ ] The cost is shown before it runs and counts against the budget
- [ ] It runs on the proven Tasks at once, each in a restored Cage, with squares appearing live
- [ ] The model joins the Compared table with its Door shown
- [ ] OpenRouter through the Custom API connector is shown working: the auth header it expects can be sent, a request can pin one upstream provider with fallbacks off, and the response reports which upstream answered; spec.md's item 11 is marked proven or failed
- [ ] A router Arm is always pinned; a request the router can't serve from the pinned upstream fails as "ours"
- [ ] The upstream provider and model id each response reports are stored with the Run, and a change in either is shown on the page
- [ ] A router Arm is shown with its Door, for example "via OpenRouter", and its Baseline is its own earlier Runs
- [ ] If the router proof fails, Try a model still ships with direct connectors only
- [ ] Tested through the HTTP surface, including a fake gateway that answers from a different upstream
