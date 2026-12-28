# Canary

A personal agent that keeps watch on the coding agent you pay for. Every night it replays tasks taken from your own git history on an identical restored computer, and in the morning it tells you whether the agent got worse, with the evidence.

Built on Fly.io Sprites for Hack-mas 2026. The plan is in [spec.md](spec.md). So far one Run works end to end: a Task from [tasks/](tasks/) is attempted in a restored Cage, checked by its tests, and shown on the page with its evidence. The Owner can also name one of their GitHub repositories and see which of its commits would make good Tasks.

Run the tests with `bun test`. There is nothing to install.
