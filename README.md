# Canary

**Did my coding agent get worse, or did I just give it a harder job?**

Canary is a personal agent that replays fixes from your GitHub history on Fly.io Sprites. It watches how often your coding agent passes the original tests and shows you the exact Runs behind a change.

[**Watch the 62-second demo**](docs/demo/README.md) · [Download the narrated MP4](https://raw.githubusercontent.com/harshalranjhani/canary/main/docs/demo/canary.mp4) · [Install Canary](#install-canary)

[![A Singing canary reporting no change over five nights across four tasks](docs/demo/canary.png)](docs/demo/README.md)

*The screenshots and video use sample results. The drill runs at an accelerated pace in the video.*

## From a commit to a verdict

1. **Pick a repository.** Canary looks for small commits that changed both code and tests. You choose which ones to keep.
2. **Prove each Task.** The commit’s tests must fail three times on the parent and pass three times with the fix. If they pass either way, the Task cannot tell you whether the agent solved it.
3. **Run a Night.** Every attempt starts from a restored checkpoint. The agent gets the request and the earlier code. Canary puts the original tests back before scoring the result.
4. **Read the evidence.** Each square is one Run. Open it to see the request, transcript, diff, test output, elapsed time and cost. Compare models side by side or press the bird to hear a spoken report when a Song is ready.

| A drop in pass rate | Inside one Run |
| --- | --- |
| [![Nightly pass rates and a grid of passed and failed Runs](docs/demo/evidence.png)](docs/demo/evidence.png) | [![A reminder fix with its diff and passing tests](docs/demo/run.png)](docs/demo/run.png) |

Canary is **Asleep** until it has enough evidence. Normally the first seven Nights establish a Baseline. Canary compares each Arm against its own Baseline over up to seven subsequent Nights. It goes **Quiet** when it detects a significant drop of at least ten percentage points. Otherwise it’s **Singing**. A change in the mix of Tasks can also move the pass rate, so inspect the grid before drawing conclusions.

### Try the drill

[Replay a real drill on Fly Sprites](docs/demo/README.md#replay-a-real-drill) or open `/demo` on your Perch. The recording uses the bundled duration Task and stays separate from your results.

Once an Arm has a Task it usually passes, press **Make the model worse**. A weaker model gets three attempts. The drill has its own verdict and never changes the nightly record. Live drills use model credit.

![A sample drill where the weaker model failed three attempts](docs/demo/drill.png)

## Install Canary

Sign in with the [Fly CLI](https://fly.io/docs/flyctl/install/) and leave room for two Sprites in your organisation. Read the [installer](scripts/install.sh) first, then run it on your computer.

```sh
curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh
```

Open the printed setup URL while signed in to Fly. Connect **GitHub** and **OpenRouter** in the Fly dashboard. **Deepgram** is optional for spoken reports. Limit GitHub and Deepgram to the `perch` label. Keep credentials in the connectors.

Choose a repository and commits, then review **both** the first comparison limit and the nightly budget before pressing **Start**. Model calls cost money. Canary plans from estimated costs, so an unexpectedly expensive Run can exceed the estimate. Set a provider spending cap too.

Run the installer again with the same settings to update when Canary is idle. Both web services start private. Only share the Visitor service using the command in the Owner controls. Public repositories can expose transcripts and diffs. For private repositories, Visitors see outcomes only. Turn sharing off before changing repository visibility.

## Why two Sprites?

| Sprite | What it does | What persists |
| --- | --- | --- |
| **Perch** | Wakes on a Fly schedule, reads GitHub, plans Runs, serves the page and makes the Song | SQLite records, evidence, settings and reports |
| **Cage** | Installs the repository, runs the coding agent and checks its work | A checkpoint of the prepared environment, restored before each attempt |

The Perch uses grants to execute commands, checkpoint and restore the Cage. A network policy limits the Cage to package registries. If a Node repository’s tests explicitly request PostgreSQL through `TEST_DATABASE_URL`, Canary can start a disposable local PostgreSQL 16 database inside the Cage. It never needs a production database URL.

## Development

Canary uses Bun’s HTTP server, SQLite and test runner. There is no build step, and no dependencies to install before you start. Run `bun test` with Bun 1.4.2. The tests use fake connectors and local stand-ins for Sprites.

Built for [Fly.io Hack-mas 2026](https://fly.io/hackmas/). [Design and experiments](spec.md) · [Glossary](GLOSSARY.md) · [Architecture decisions](docs/adr/)
