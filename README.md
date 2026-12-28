# Canary

A personal agent that keeps watch on the coding agent you pay for. Every night it replays tasks taken from your own git history on an identical restored computer, and in the morning it tells you whether the agent got worse, with the evidence.

## Get your own

With the [Fly CLI](https://fly.io/docs/flyctl/install/) installed and signed in, run this on your computer:

```sh
curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh
```

It makes two Sprites in your own Fly.io organisation and prints the address of your setup screen, which asks you to connect GitHub and OpenRouter in the Fly dashboard. Limit the GitHub and Deepgram connectors to Sprites with the label `perch`, so that the agent being measured can't reach them. Run the command again, with the same settings if you gave it any, to update.

## About

Built on Fly.io Sprites for Hack-mas 2026. The plan is in [spec.md](spec.md). So far one Run works end to end: a Task from [tasks/](tasks/) is attempted in a restored Cage, checked by its tests, and shown on the page with its evidence. Canary can also build the Cage for a repository: its own agent works out how to install and test it, and what worked is checkpointed. The Owner can also name one of their GitHub repositories and see which of its commits would make good Tasks. A chosen commit becomes a Task once its tests have failed three times without the fix and passed three times with it.

Every night each Arm attempts as many Tasks as the budget covers, and the Tasks take turns when not all of them fit. On their own copy of the page, behind Fly's login, the Owner can start a Night at once and change the budget and the time.

A new Owner starts at `/setup` on their own copy of the page: connect GitHub and OpenRouter, pick a repository, choose commits, and press Start. Canary then builds the Cage, proves the Tasks and compares two Arms on them.

The page shows whether the canary is Singing, Quiet or Asleep, with one sentence saying why, then the evidence by Night, the agents compared, and how it is kept honest. With Deepgram connected, pressing the canary plays the Song: the last Night's report, spoken.

The page is private until the Owner makes it public, with a command their controls show. Visitors then see everything of a public repository, and only the outcomes of a private one.

The Owner can also try any model their connectors offer: Canary shows the cost, has the model attempt the Tasks at once through one pinned upstream, and puts it beside the others.

Run the tests with `bun test`. There is nothing to install.
