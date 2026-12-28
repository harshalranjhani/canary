# Canary

A personal agent that keeps watch on the coding agent you pay for. Every night it replays tasks taken from your own git history on an identical restored computer, and in the morning it tells you whether the agent got worse, with the evidence.

Entry for Fly.io's Hack-mas 2026 (26 December 2026 to 1 January 2027). Status: one Run works end to end, on a hand-written Task, the cage can be built for a repository, a commit can be turned into a proven Task, a Night runs on a schedule, the Owner can start one and change its budget and time, and a new Owner is taken through setup to a first comparison. The model can be made worse on purpose, to watch the canary go Quiet, and any model the Owner's connectors offer can be tried on the Tasks at once. The page can be made public, and shows only outcomes for a private repository.

Canary is a product anyone can use, but there is no hosted service: each Owner installs their own Canary on their own Sprites with one script. See [Getting your own Canary](#getting-your-own-canary) and [ADR 0001](docs/adr/0001-each-owner-installs-their-own-canary.md). The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

## The idea in one minute

Everyone who uses a coding agent has had the week where it feels worse. Nobody can tell whether the model changed, the tool changed, or they are just tired. Public trackers answer for a public benchmark, not for your code.

Canary answers for your code:

1. You point it at a repository. It reads the history and proposes commits that make good tasks: ones that changed code and tests together.
2. For each task it builds the state just before the commit, and keeps the commit's own tests as the check.
3. It installs the project once on a Sprite and checkpoints it. That checkpoint is the one computer every run starts from.
4. Every night it restores the checkpoint, hands the task to the coding agent, runs the tests and records what happened. The repo, the dependencies, the agent's version and the request are identical each night. Only the model behind the API can have changed.
5. In the morning it reports. Most mornings the answer is "no change", which is worth knowing too: it wasn't the model, it was you.

The canary on the page sings when all is well and goes quiet when something dropped.

## Why this, and why now

Checked on 27 December 2026:

- **The complaint is everywhere.** Hacker News's most-voted posts that week included "Tell HN: Claude is stopping my everything" (1,649 points), "Opus had silently removed full protein sequences from our mutation SFT data" (1,540), "Ask HN: Where did you move to from Claude Code" (1,415), "Tell HN: OpenAI is nerfing their models too" (575) and "Show HN: Tracking HN sentiment on AI labs and their models" (494).
- **Public trackers exist and miss things.** Marginlab runs 50 SWE-Bench-Pro tasks a day through Claude Code. One April 2026 write-up says it still showed "Nominal" while users were reporting a regression. A public benchmark can't see a change that only hits your kind of work.
- **Public benchmarks are in the training data.** Tasks from your own recent or private commits can't have been memorised.
- **It hasn't been done here.** Of 183 Hack-mas entries on GitHub that day, none measured a model or an agent over time.

## What exists already, and how this differs

| What | What it does | What it doesn't |
|---|---|---|
| Marginlab's Claude Code tracker | A fixed public benchmark, daily, through the real CLI | Your code, your tasks, other agents |
| LiveNerf and similar | Pre-registered daily public tracking | The same |
| EvalView, promptry, llmci, ankora | Compare prompt or agent outputs against a saved baseline, run from CI or cron | Build tasks from your commits, or give each run a whole restored computer |
| SWE-bench | The method this borrows: start before a real fix, pass when the fix's tests pass | Personal, nightly, or yours |

From their descriptions; I haven't read every tool's docs in full. Before the README claims "nobody does this", read EvalView's docs properly.

## Design principles

Four things Canary holds itself to, learned from projects built on Sprites before it:

- The idea fits in one sentence.
- A Sprite feature is essential rather than decorative: see [Why this needs Sprites](#why-this-needs-sprites).
- A Visitor can press something on a live page and watch it work: see [The drill](#the-drill).
- It has some character. Hence the canary.

## The contest rules, and how we meet them

| Rule | How |
|---|---|
| Built during Hack-mas | New repository, first commit after 26 December. No code from any earlier project |
| An agent that runs on Fly.io Sprites | Everything runs on Sprites: the agent, the runs, the page |
| Uses at least one Sprites connector | GitHub, a model connector, Deepgram |
| A personal agent | It works for one person: finds their tasks, builds their environment, runs their checks, explains the failures |
| Link to code, a demo, a short description | Public GitHub repository, our own Canary's public page (no sign-in), two sentences |
| A post on X, Bluesky, LinkedIn or Reddit tagging @flydotio | With a short video |
| Deadline | Before midnight PST on Friday 1 January, which is 13:30 IST on Saturday 2 January |

Several projects per person are allowed since 27 December. The submission form (read on 27 December) asks for: name, email, the email on the Fly.io account if different, the agent's name, what it does in a sentence or two, which connectors, a public GitHub repo, a demo link ("tell your agent to make the url public"), the social post, and optionally anything else to add. It does not say the demo must work without sign-in; ours does anyway.

On the form and on the page Canary is described as a personal agent that watches your coding agent for you, never as an "eval tool".

### Connectors used

- **GitHub**: reads the Owner's repositories.
- **OpenRouter**: the agent under test, and Canary's own agent.
- **Deepgram**: the canary sings the morning report.

Only connectors Canary needs. None is added for its own sake.

## Who it's for

One developer who pays for a coding agent, uses it daily on their own repositories, and wants a straight answer to "did it get worse, or is it me?" and "would the other one do better on my code?".

That developer is the **Owner** of their Canary. Anyone else looking at a Canary's public page is a **Visitor**. There are no accounts and no "users".

## In and out

**What the Owner gives it**

- One repository of their own (more can be added later).
- Which commits to use as tasks, or "take the best ten".
- Which arms to compare (default: the current snapshot of a model and the one before it, through the same coding agent and the same upstream).
- A nightly budget (default $5) and a time for the nightly run.
- Connectors in their Fly dashboard: GitHub, OpenRouter (or a model provider's own connector), and optionally Deepgram.

**What it gives back**

- A verdict each morning: Singing, Quiet or Asleep, with one sentence saying why.
- For every run: passed or failed, the cause if it failed, the agent's transcript, the diff it made, the test output, and the turns, tokens, seconds and cost.
- Arms side by side on the same tasks: pass rate, median time, median cost.
- The Song: the verdict spoken, about 20 seconds.

**What is being measured**

Not a public benchmark and not a graded answer. Each task is a real commit from the Owner's history: the agent starts from the code just before that commit, is given the commit's request, and passes only if the commit's own tests pass afterwards and no test that passed before now fails. Nothing is scored by a model's opinion.

## How Canary uses AI

Three separate uses, kept apart on purpose:

| Use | Where | Which model | Through |
|---|---|---|---|
| **The agent under test** | The cage | Whatever the arm says | The arm's door: the OpenRouter connector by default, or a provider's own connector |
| **Canary's own agent**: works out how to install and test a repository, files each failure under a cause, writes the morning sentence | The perch | One fixed model, the same every night | The OpenRouter connector, pinned to one upstream |
| **The Song** | The perch | Deepgram text-to-speech | The Deepgram connector |

Passing or failing is never decided by a model: it is the test command's exit. Canary's own agent only chooses, explains and describes. The statistics are plain arithmetic.

### Doors, and OpenRouter

A **door** is the way a model is reached: the provider's own API, a router such as OpenRouter, or a subscription. The same model can behave differently through different doors, so the door is part of the arm and is shown wherever the arm is.

Version one's default door is **OpenRouter**, through Fly's own OpenRouter connector: the Owner gives Fly their OpenRouter key in the dashboard and says which Sprites may use it, and the key stays with Fly. One connector reaches every model OpenRouter carries, so the arms, Canary's own agent and Try a model all need only this one. Proven from a Sprite on 28 December 2026 with Claude Code and two DeepSeek snapshots.

A router may send the same request to different upstream hosts on different nights, which is the kind of unseen change Canary exists to rule out. So every arm through a router follows four rules:

1. **Pinned.** The request names one upstream provider and turns fallbacks off. If the router can't honour that, the run fails as "ours" rather than being answered by someone else.
2. **Recorded.** The upstream provider and model id reported in each response are kept with the run. A change in either is shown on the page.
3. **Labelled.** The arm is shown with its door, for example "Claude Code 2.1.286 · deepseek-v4.1-flash-1214 · via OpenRouter (StepFun)". It is never presented as the direct door.
4. **Compared with itself.** Its baseline is its own earlier runs. Beside a direct arm in the Compared table, the difference in door is visible.

With those, a router arm is a fair thing to measure, and for an Owner who uses OpenRouter day to day it is the right one: it is the door they actually use.

An Owner who would rather have nothing between the request and the model can connect a provider's own connector (Anthropic, OpenAI, Google) as well, or instead. That is a direct door. The same model through both doors is two arms.

Claude Code speaks Anthropic's API, and OpenRouter answers in that format through the connector: proven on 28 December 2026, with the [exact settings](#items-1-3-4-5-and-11-claude-code-through-the-openrouter-connector). If a later version stops working this way, the order is: Codex, which speaks the OpenAI API; then the Bare arm. Canary's own agent only needs one fixed model through the same connector, pinned the same way.

## Getting your own Canary

### Install

One script in this repository, [scripts/install.sh](scripts/install.sh), run from the Owner's machine with the Fly CLI. It creates the perch and the cage in the Owner's organisation, sets the labels, the grants and the schedule, starts the perch's two services, and prints the URL of the setup screen. About a minute.

```sh
curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh
```

Running the script again updates Canary's own code. It does not touch the cage's checkpoint, so the arms and the measurements are undisturbed. There is no other update mechanism in version one.

How it works (ticket 16, 28 December 2026):

- **Checked before anything is made**: the Fly CLI, a login, the organisation, and room. The Sprites API's `GET /v1/organization` gives `active_sprite_limit`. A limit of 3 or less is taken to be the Free plan, where it counts every Sprite; on the other plans it counts only those running at once, so there is always room. The account here reads 100, so the Free plan's own answer hasn't been seen.
- **What is there is left alone**, so a second run carries on from an install that was cut short, and an update changes only the code. The cage is never touched again once it has a checkpoint; the first is `canary-empty`, made by the install. The run time, the records and whether the page is public stay as they are.
- **An update is refused while something is under way** (a night, a drill, a build, setup), because it restarts Canary, which would cut that off. The script asks the Owner service, at `/under-way`, before it begins and again just before it swaps the new code in.
- The perch fetches the code itself, from this repository's main branch. The example tasks in `tasks/` are left out, so that a new Owner's nights run only their own.
- The nights are at 02:30 in the time zone of the computer the script is run on. A zone can't be changed in place: delete the automation `canary-night` and run the script again.
- `CANARY_ORG` names an organisation other than `personal`, and `CANARY_NAME` starts the Sprites' names with something other than `canary`. The top of the script lists all it takes.
- Measured on real Sprites (since destroyed): 36 s from nothing, 17 s for an update. The Fly CLI's own usage reporting was turned off for both: it added 5 s to every command on the machine used, and the first install took 157 s with it on.

### Sign-in

The perch runs two HTTP services:

- **The page**: private until the Owner makes it public, with a command they run from their own machine.
- **The Owner's controls**: always private.

A private service is behind Fly's own login, for the organisation's admins. So the Owner signs in with the Fly account they already have, and Canary holds no passwords, no sessions and no user table. The Owner's own login was proven on a real Sprite on 28 December (a second admin, or a member who isn't one, was not tried); see [Item 9](#item-9-a-public-page-beside-a-private-owner-service).

### Setup

One screen, four steps that reveal in order, each with a default already chosen:

1. **Connect**: GitHub, OpenRouter (or a model provider's own connector) and Deepgram, each shown as connected or missing, with a link to the dashboard page that connects it. Connectors can only be set up from the dashboard. Deepgram is optional; without it the canary has no Song.
2. **Repository**: pick one from the Owner's GitHub repositories.
3. **Tasks**: the candidate commits with a one-line reason each, the best ten ticked. Once Start is pressed, the proof runs live beside them.
4. **Start**: shows the cost before anything is spent ("First comparison: about $6. Then up to $5 a night."), both figures editable. Then it builds the cage, proves the tasks and runs two arms on the proven ones straight away.

With the defaults accepted that is four clicks, and the Owner has a real comparison within the hour rather than waiting a week for drift.

How it works (ticket 15, 28 December 2026):

- **Proof comes after Start, not before.** A task can only be proven in a cage built for its repository, and building asks a model, so doing either earlier would spend money before the cost was shown. Start builds the cage, proves the ticked commits one after another beside their names, then makes the first comparison of those that were proven.
- It is at `/setup` on the Owner service, and the Owner's copy of the page leads there until setup is done. Which steps are open is in the address, so nothing is kept until Start is pressed.
- **Connect** needs GitHub and every door the arms and Canary's own agent use. All of those are OpenRouter for now, so a provider's own connector can't stand in for it until an arm uses one. The screen asks again every two seconds while something is missing.
- **Repository** lists the repositories the Owner's GitHub account owns, not those of organisations it belongs to, the one pushed to last first.
- **The first comparison** is a night of its own, between the first two arms (Current and Previous for ours), with its own limit. The screen says what the runs are likely to cost, $0.20 for ten tasks at the first guess of a cent a run, and the limit starts at twice that, so that a low guess doesn't end the comparison halfway. What Canary's own agent spends choosing the commands isn't in it.
- **When it stops** (the repository can't be installed or tested, none of the commits makes a fair task, a restart, a comparison cut short), the screen says why. The Owner can choose another repository, or try again: a cage already built is kept, and so are proven tasks that are chosen again. One that is unticked is forgotten, unless it already has runs.
- Tried on one real Sprite (since destroyed) as far as the Tasks step, with no model called: all three connectors were seen, `GET $G/user/repos` listed 209 repositories in 2.5 s, and the candidates of `blurt` came in 1.4 s. Start has only been tried with a stand-in for the cage and the model.

### What a Visitor can see

A new Canary's page is private. When the Owner makes it public:

- for a public repository, everything is shown: requests, transcripts, diffs, test output;
- for a private repository, only outcomes are shown: the verdict, the chart, the grid and the causes. No request text, transcript, diff or test output.

How it was built (ticket 18, 28 December 2026):

- **Making it public** is the command from [Item 9](#item-9-a-public-page-beside-a-private-owner-service), shown under "Your controls" with a copy button. The perch reads `exposure` each time the Owner opens the page, and shows the command that changes it from what it is now. It takes its own name and the organisation's from the page's `public_url`.
- **The page service reads the records through one filter**, [src/perch/outcomes.ts](src/perch/outcomes.ts), and has nothing else to read. What the filter leaves out can't be asked for at any address, a drill's runs included.
- **A private repository's task is called "Task 3"**, because its title is the first line of its request. Also left out are the repository's name, the proofs, and the note beside a run's cause, which can quote what the agent printed. A Song that says such a title isn't offered to Visitors or played for them.
- **Compared stays**, since pass rate, median time and median cost say nothing of the code. A run's own page leaves out its turns, tokens and cost, which come with the transcript.
- **It goes by repository.** With one public and one private, only the private one's tasks are limited. Hand-written tasks are always open.
- **Private until GitHub says otherwise.** Canary asks when it builds the cage, before it reads a commit for a task, and at the start of each night. So a repository made private on GitHub can stay open here until the next night. If GitHub no longer shows it under that name, it counts as private. If GitHub can't be asked, its last answer stands.
- **For a public repository**, Visitors also see the tasks made from its commits with what the proof found, rejected ones included, and how the cage was built for it.
- Tried on one real Sprite (since destroyed), with no cage and no model called: the page's own two commands took it from private (302) to public (200) and back, and the Owner service answered 302 throughout. `-o` took the organisation's name from the address as well as `personal`.

## What it does, step by step

### 1. It finds tasks in your history

Given a repository, Canary reads recent commits through the GitHub connector and keeps the ones that:

- changed at least one test file and at least one non-test file,
- are small (default: under 200 changed lines outside tests, at most 8 files),
- have a message that says what was wanted, or link to an issue or pull request that does.

It looks at the last 300 commits. The rules are plain code, with no model involved: a message says what was wanted when, leaving out words like "fix", "update" and "tests", file names and links, at least two words remain. The best candidates change code rather than only documents, add to the tests, explain the request in more than a title, and are small. The first commit, a commit that only deletes tests or only moves files, and a merge that repeats a single listed commit are left out too.

It shows the candidates with a one-line reason each. You pick, or let it take the best ten.

### 2. It turns a commit into a task

A task is:

- **Start**: the repository as it was at the commit's parent.
- **Request**: the commit message, plus the linked issue or pull request text if there is one. Canary may tidy the wording but never adds a hint about the fix. The original stays beside it.
- **Check**: the commit's test files, copied over whatever the agent left, then the test command. Following SWE-bench: the tests the commit made pass must pass, and the tests that passed before must still pass.

How that works (ticket 08, 28 December 2026):

- The Owner presses "Make it a task" beside a candidate, once the cage has been built for that repository. The first parent and the commit are each copied and checked against git's tree hash. No patch is needed, so merges and binary files work like any other commit.
- **A task's check is the whole test command**, exactly as it was proven when the cage was built, because not every test runner takes the paths of files. At the real commit every test passes, so passing means both that the commit's tests pass and that nothing older broke. The price: when the check fails, Canary can't tell an older test that broke from the commit's own, so such a run is filed as "wrong fix" with a note saying that, never as "broke something". Hand-written tasks still name their tests.
- Every test file at the commit goes over what the agent left, not only those the commit changed, so deleting or weakening an older test doesn't help. Test files the commit deleted, and any the agent wrote for itself, are taken out first.
- The request is the message, then each issue or pull request it mentions, the pull request it came from, and the issues those say they close. Tidying is plain code that only leaves things out (template comments, sign-off trailers, "generated with" lines), so it can't add a hint. No model is asked.
- A task keeps to the checkpoint and test command it was proven with, even when the cage is built again.

### 3. It proves the task is fair before using it

Each new task is run three times in two states, with no model involved:

- start state plus the commit's tests: the target tests must **fail**,
- the real commit: every test must **pass**.

A task that doesn't behave that way all three times is rejected with the reason ("its tests pass without the fix", "flaky: passed 2 of 3"). Only proven tasks are scheduled.

All six are always run, each in a cage restored for it, with the same script that later checks a run. When the cage or GitHub fails in the middle, the task is neither proven nor rejected, and the Owner can try again. The task's files are kept in the records once it is proven, so a run needs nothing from GitHub.

### 4. It builds the cage once

Canary's own agent reads the repository, works out how to install it and how to run its tests, tries both, and writes what worked into `canary.yml` for that repository. Then it checkpoints the Sprite. That checkpoint holds the repository, its dependencies, the test tools and the coding agents at fixed versions.

How that works (built and tried on real Sprites on 28 December 2026, ticket 09):

- The perch copies the repository through the GitHub connector, checks the copy against git's own tree hash, and sends it to the cage. A submodule is left as the empty folder a plain clone gives.
- Canary's agent gets up to three tries. Each starts from an empty cage, and it is told what the last one printed. What worked is kept in the records and shown to the Owner as `canary.yml`; nothing is written to the repository.
- "Worked" means the install command and the whole test suite both exit 0, **and** the same test command fails once every test file has been replaced with nonsense. Without that last check, `true` or `npm test || true` would pass.
- The cage must already be limited to package registries, or nothing is run in it. See [The cage's network](#the-cages-network).
- Before a run's start state is put in place, the repository's current files and its history are deleted from the cage, because the fix is in them. What the install added stays, and is kept out of the diff.
- Two limits. If the install itself compiles the project (a `dist/` folder, say), that copy of today's code stays in the cage; Canary's agent is told to avoid it, but nothing enforces it. And the test command is proven for the whole suite, not with the paths of single test files after it, which `go test ./...` for one doesn't take. So a task made from a commit runs the whole suite (ticket 08, below).

If the repository needs a database or another service, it runs in Docker inside the Sprite and is part of the checkpoint.

### 5. Every night it runs

On a schedule (default 02:30 in the owner's time zone), for each task and each arm chosen for that night:

1. Restore the cage to its checkpoint.
2. Put the task's start state in place.
3. Start the coding agent with the request, unattended, with limits on time and turns.
4. When it stops, copy the commit's tests in and run the check.
5. Keep the result, the agent's full transcript, the diff it made, the test output, and the tokens, time and cost.

How that works (ticket 10, 28 December 2026):

- **The schedule** is an automation on the perch called `canary-night`, made from outside by [scripts/install.sh](scripts/install.sh). At the owner's time it posts to `/nights` on the Owner service. If the cage is in use the answer is 503, and `curl` asks again each minute for up to two hours.
- **The time zone lives in the schedule.** Only the Fly CLI can set one; `sprite-env` inside the perch has no option for it, but it can read it, and it can change the time and leave the zone as it was. So the perch reads the zone from the schedule when it starts, and a night belongs to the day it began there.
- **The plan.** A task is taken for every arm or not at all, as many as the budget is likely to cover, those that waited longest first. A run is expected to cost the dearest of that task's last three with that arm in the past week; failing those, the arm's average, or an even share of the budget if that is less; failing that, a guess written with the arm ($0.01 for ours). So one costly run holds its own task back for a week and no other, and every task gets its try.
- **The budget holds during the night too.** Before each run, what was spent and what the rest of that task is likely to cost must still fit, or the night ends there and says so. One run that costs far more than expected can still go over: nothing stops a run on its cost. What Canary's own agent spends reading a failure isn't counted.
- **The full set runs weekly by taking turns**, never by going over the budget. When the budget is too small to get through every task in seven nights, the page says so. A task that alone costs more than the budget is tried again about once a week, and the night stops when it proves as dear as before.
- **A night always ends.** A run stopped at a limit, or lost to Canary's own trouble, is filed and the next one starts. A night cut off by a restart, or one that found OpenRouter not connected, is marked "not complete" on the page, and isn't taken up again.
- **On the page** a night is a column, and a run it planned but never made has its own mark.
- Tried on two real Sprites (since destroyed), with a script standing in for the coding agent, so no model was called. The perch was asleep, was woken by the schedule at 13:26:00 UTC, began the night at 13:26:01, and made three runs, one an arm, about 11 s each (5 s of that the stand-in). Then it checkpointed itself, and was asleep again by 13:28:16, its hold having ended at 13:27:35.

### 6. It reads the failures

Each failed run is filed under one cause:

- **refused**: the agent declined the task,
- **gave up**: it stopped without a change,
- **wrong fix**: it changed code and the tests still fail,
- **broke something**: the target tests pass and others now fail,
- **ran out**: it hit the time or turn limit,
- **ours**: the environment failed (network, disk, the test runner). These are left out of the score and listed apart.

How a cause is settled (ticket 11), in this order. Only the last step uses a model, so most failed runs cost nothing to file:

1. **ours**, when the agent never got a fair go: the restore, a job or the connection failed, something other than the arm answered, or the agent crashed or was killed before its limit. A model's own refusal is not ours, even when the agent reports it as an API error.
2. **ran out**: the agent was stopped at its limit on turns or time, whatever state it left the code in. A run stopped at a limit whose tests pass has still passed.
3. **ours** again, when the test command couldn't be started at all (exit 126 or 127), neither for the target tests nor for the older ones.
4. **broke something**: the target tests pass and others fail.
5. **wrong fix**: the target tests fail and the diff isn't empty. For a task made from a commit all the tests run together, so this covers an older test that broke too.
6. **refused** or **gave up**: nothing was changed, and Canary's own agent reads what the agent said to tell which. If it gives no usable answer in two tries, the run is filed as "gave up" with a note saying so, because stopping without a change is a fact.

Known limits: an agent that breaks the test runner itself is filed as ours; tests killed for their memory, or a runner that is missing but exits 1, count against the agent; and any file left behind counts as a change, so a stray one makes a give-up a "wrong fix".

### 7. It decides whether anything changed

See [Deciding what counts as a change](#deciding-what-counts-as-a-change). The short version: it compares the last few nights against a baseline, and speaks up only when the difference is bigger than the noise between identical runs.

### 8. It reports

- **The page**: the canary, the chart, the grid of tasks by night, every run open to inspect.
- **The Song**: a spoken morning report through Deepgram, about 20 seconds.

How the Song works (ticket 19, 28 December 2026):

- It is made at the end of each night, before the perch checkpoints itself, and kept in the records as MP3. It says the page's own sentence, then how many of the runs in that night's column passed, for each agent. No model writes it.
- An agent is named by its model, door and upstream, without the coding agent's name and version, to keep to the length.
- A press on the canary plays the Song of the last night that ended, and another press stops it. If the page would now say anything else, as it does once another night is under way, the canary is silent until the next Song, so the two never disagree. "Run now" makes a night like any other, so it ends with a Song too.
- Without Deepgram, or when it fails, the canary is a drawing that can't be pressed, and nothing says why. A failure is written to the perch's log. A night cut off by a restart has no Song either.

A dated log committed to a repository, and a message on mornings when something changed, are left for after version one.

## What it won't do

- It doesn't rank models for anyone else. Results are for one person's tasks.
- It doesn't call a change from one bad night.
- It doesn't push to your repositories, open pull requests or touch your code. It only reads them.
- It isn't a hosted service. Nobody but the Owner holds their results, their keys or their code.
- It doesn't claim to test one door when it is using another: not a subscription when it is using API billing, and not the direct API when it is going through a router. See [Models and billing](#models-and-billing).

## Words

Defined in [GLOSSARY.md](GLOSSARY.md): Owner, Visitor, Canary, Perch, Cage, Singing, Quiet, Asleep, Song, Task, Arm, Door, Run, Night, Baseline.

## Architecture

Two Sprites per Canary, both in the Owner's own Fly organisation.

```
  Visitor ─page (public if the Owner says so)──┐
  Owner ───page + controls (Fly login)─────────┤
                 ┌─────────────────────────────▼ perch ─────────────────────────┐
                 │ Canary's agent · schedule · records (SQLite)                 │
                 │ services: page, owner controls                               │
                 │ connectors: GitHub, model (for its own thinking), Deepgram   │
                 └───────────────┬──────────────────────────────────────────────┘
                                 │ grants: sprite.restore, sprite.exec,
                                 │         sprite.checkpoint
                 ┌───────────────▼────────── cage ──────────────────────────────┐
                 │ your repo + dependencies + coding agents, checkpointed       │
                 │ connectors: the model under test, nothing else               │
                 │ network: none, or package registries only                    │
                 └──────────────────────────────────────────────────────────────┘
```

A second cage forked from the same checkpoint, so two arms run at once, is left for after version one.

### `canary-perch`

- Canary's own agent: finds tasks, builds the cage, reads failures, writes the report.
- The schedule: a Sprite automation on a cron expression, in the owner's time zone. The Sprite sleeps the rest of the time.
- The records: one SQLite file.
- Two HTTP services: the page, and the Owner's controls. See [Sign-in](#sign-in).
- Connectors: GitHub (read repositories), a model connector for its own thinking, Deepgram.

### `canary-cage`

- Holds the repositories under test and the checkpoints.
- Runs every task. Restored to its checkpoint before each run.
- Connectors: only the model under test. **No GitHub.** The agent being measured can't reach your repositories or any credential.
- Network: locked. If the dependencies are already in the checkpoint, the cage needs no internet at all, since connectors are reached over the Sprite's own bridge rather than the network.

### The cage's network

Settled on 28 December 2026 (ticket 09). A Sprite's network policy can only be changed from outside it, through the Sprites API. From inside, `sprite-env policy network set` and `delete` answer 403, `network_policy_read_only`, so the agent under test can't loosen it, and the perch can't change it either. So the install sets it once, before the cage's first checkpoint, from [src/cage/network.json](src/cage/network.json):

```sh
fly sprites network-policy set -o <org> -s <cage> --yes --file src/cage/network.json
```

The policy is Fly's `package-registries` preset and one address more. Canary reads the policy before it builds and again after the checkpoint, and refuses a cage that can reach anything else. A policy that denies everything is accepted too, once a repository needs nothing from a registry.

- Reached under the preset: npm, PyPI, the Go proxy and its checksums, crates.io, nodejs.org. Not reached: GitHub and its download hosts, apt, Maven, RubyGems, Docker Hub, ghcr.io, jsDelivr. So a repository that needs apt packages, a Docker image, or Ruby or Java packages can't be installed for now.
- The one address more is `storage.googleapis.com/proxy-golang-org-prod/`. The Go proxy sends its larger modules on to it, and without it `go mod download` failed on `paste`. The rest of that host stays denied.
- **A gap to know about**: a registry can also hold the repository itself. The Go proxy serves any public Go module, so an agent could in principle download a later version with the fix in it. Denying the network after the build closes that, but only the Owner can do it, from outside.

### Why two

The thing being measured runs code it wrote itself, unattended, with every permission check off. It must not share a computer with Canary's records, the GitHub connector or the page. Two Sprites and a grant make that a property of the platform rather than a promise in a prompt.

### How the perch drives the cage

Service grants can cover platform capabilities by label: `sprite.restore`, `sprite.exec`, `sprite.fork`, `sprite.destroy`, `sprite.checkpoint`. The perch holds `sprite.restore`, `sprite.exec` and `sprite.checkpoint` for Sprites labelled `cage`, and uses them from inside with no API token:

```sh
sprite-env sprite exec canary-cage --no-stream -- sprite-env keep-awake --for 1h
sprite-env sprite restore canary-cage <checkpoint>
sprite-env sprite exec canary-cage --no-stream -- sh -c \
  'sprite-env keep-awake --for 1h; setsid nohup sh ~/job.sh >/dev/null 2>&1 </dev/null &'
sprite-env sprite exec canary-cage --no-stream -- cat /home/sprite/result.json
```

**The exec comes before the restore on purpose.** A restore doesn't wake a sleeping cage: it is refused, and the cage is then unusable for about two minutes. See [Item 2](#item-2-the-perch-drives-the-cage), which also says how to read an exec's result.

**An exec lasts at most 10 minutes** (`timeout_ms` at most 600000). A coding task can take longer, so a run is started as a background job inside the cage and the perch polls for its result file with short execs. A keep-awake hold (at most an hour per call, renewable) keeps the cage running while it works; without one the job is paused about 30 seconds after the last exec.

### Getting a repository into the cage without giving it GitHub

The perch copies the repository at the commit's parent, and at the commit, through the GitHub connector, and sends the files with each job (tickets 08 and 09). So the cage needs no service, grant or clone, for public and private repositories alike; the private service proven under item 6 was not needed. The commit's tests go with the check's job, which starts only once the agent has stopped, and the fix itself is sent only for the proof, when there is no agent.

GitHub's tarball endpoint redirects to another host (`codeload.github.com`), and the perch can follow it. A tarball can still leave files out without saying so, so the perch checks it against git's own tree hash and reads the tree through the API when they differ. See [Item 6](#item-6-repository-contents-through-the-github-connector).

### Models and billing

Checked on the account on 27 December 2026. The connector catalogue listed 136 providers, including:

- **Anthropic** (API key), **OpenAI** (API key), **Google Gemini** (API key), Bedrock, Cerebras and others,
- **Claude (linked billing)**: "Bill a Sprite's Claude API requests to your own Claude organization". This is API billing, not a Max or Pro subscription,
- **Deepgram**: prerecorded speech recognition and text-to-speech,
- **GitHub** (OAuth, scopes `repo` and `read:org`),
- **OpenRouter** (API key), seen in the dashboard on 28 December; the first search of the catalogue missed it.

Fly's site also lists a **Codex (ChatGPT subscription)** connector, but it was not offered on this account that day; the catalogue says providers vary by organization during rollout.

So version one measures API doors, OpenRouter by default, and says which on the page. A subscription lane may behave differently from the API. If the Codex subscription connector appears, it becomes an arm.

No connector was connected on the account on 27 December. On 28 December the Owner connected GitHub, OpenRouter and Deepgram. Connecting them is a dashboard step for the owner. Each connector is given to Sprites by name prefix, by labels, or to every Sprite.

Checked from a Sprite on 28 December (ticket 04): all three connectors were open to every Sprite (`allow_all: true`), so the cage could reach GitHub. The prefix `canary-` would not fix that, because the cage's name starts with it too. GitHub and Deepgram need to be limited to a label only the perch carries (`perch`); the prefix suits OpenRouter, which both Sprites use. Later that day the Owner limited OpenRouter to the name prefix `canary`, and the other two, but by the name prefix `perch` rather than the label: the cage is now refused, and so would `canary-perch` be. The Owner has since changed both to the label (seen from a Sprite the same day, ticket 06). The OpenRouter key's limit was $5 a month, resetting on 1 January, with nothing used when first read.

### The coding agents

Found preinstalled on a new Sprite on 27 December 2026, under `/opt/s2-default`:

| Agent | Version |
|---|---|
| Claude Code (`claude`) | 2.1.286 |
| Codex (`codex`) | 0.159.2 |
| Gemini CLI (`gemini`) | 0.62.0 |
| Antigravity (`agy`) | 1.2.14 |
| Cursor (`cursor-agent`) | 2026.09.28 |
| GitHub Copilot CLI (`copilot`) | 1.0.90 |
| Grok (`grok`) | 1.0.44 |
| Muse (`muse`) | 1.0.1 |
| Pi (`pi`) | 0.99.2 |
| Amp (`amp`) | a December 2026 build |

Also there: Node 26.10, Bun 1.4.2, Python 3.14.8, git 2.53, sqlite3, 8 CPUs, 8 GB of memory, 100 GB of disk. Claude Code's settings on the Sprite already default to bypassing permission prompts. Out of the box `claude -p` answers "Not logged in": it needs pointing at a connector.

Because the agents are files on the Sprite's disk, a checkpoint pins their versions. That is the point: the binary can't drift between nights unless Canary updates it on purpose.

### Three kinds of arm

- **Frozen**: the agent at the checkpointed version. Anything that changes is on the model's side.
- **Latest**: the agent updated before the run. This is what you'd actually experience day to day.
- **Bare**: no coding agent at all, just Canary's own small tool loop (run a command, edit a file) calling the model through the connector.

Read together they say where a drop came from: Frozen and Bare both drop, the model changed; only Latest drops, the tool changed.

Version one ships Frozen. Bare is next, and is also the fallback if Claude Code and Codex ever stop working through the gateway. Latest is left for after version one.

### Checkpoint, restore and fork

Measured on real Sprites on 26 December 2026:

| Action | Time |
|---|---|
| Create a Sprite | about 3 s |
| Checkpoint from inside | 0.6 s |
| One Sprite restoring another by grant | 3.8 s, app answering straight after |
| Fork from inside | 0.9 s, first request 4.3 s |
| Wake from sleep | about 1.3 s warm, 4 to 5 s cold |

Also confirmed: writes in a fork don't touch the source; a Sprite with its network denied still reaches the connector gateway; a schedule made from inside runs on time; Docker works and comes back after a restore.

`sprite-env` has no fork command. Forking from inside goes through the local API socket (`POST /v1/sprites/<source>/control/fork`), which I didn't find documented and which could change. Version one only restores in place; fork would be for a second lane later.

### Limits to design around

- **Free plan: 3 Sprites.** A Canary takes two, perch and cage, so runs are serial and one repository is the default. The install script checks there is room before creating anything.
- Checkpoint, restore and fork: 30 a minute. The last 100 checkpoints are kept. Fork depth 8.
- An exec lasts at most 10 minutes.
- A Sprite may make 2,000 connector requests a minute with 32 open at once.
- The first network rules cold-restart a Sprite. A Sprite with a network policy can't be suspended; it warm-stops instead.
- A fork inherits its source's network policy, labels, config and schedules, but not its URL settings.

### What it costs

Sprite compute is small: the perch sleeps all day, and the cage runs for the length of the night's runs.

The model is the real cost. Fly's own customer story puts a complete coding task at about 64 cents. On that figure:

| Nightly plan | Runs | Rough cost a night |
|---|---|---|
| 8 tasks, once each | 8 | about $5 |
| 10 tasks, three times each | 30 | about $19 |

That figure is for a frontier model. A small model costs a fraction of it, and the upstream matters as much as the model: on 28 December OpenRouter listed `deepseek/deepseek-v4.1-flash-1214` from about 70 upstream endpoints, from $0.02 to $0.90 per million input tokens, at different quantizations (4-bit, 8-bit, or unstated). The price shown for a model is its cheapest upstream's. An unpinned request could land on any of them, which is why arms are pinned.

So there is a nightly budget (default $5), set by the Owner at setup, where the cost of the first comparison is shown before it runs. Canary rotates tasks to stay inside it, and runs the full set weekly. A smaller budget means a change takes more nights to confirm, and the page says how many.

## Deciding what counts as a change

Identical runs of the same task don't always end the same way. Everything here exists to avoid crying wolf.

- **Baseline**: the first seven nights, or a backfill (the same tasks run many times in one go).
- **The main signal**: pass rate over the last seven nights against the baseline, compared with Fisher's exact test. Canary goes quiet only when the difference is unlikely to be chance (p under 0.05) **and** at least 10 points.
- **A flipped task**: a task that passed every time in the baseline and now fails every time is flagged by name, even if the overall rate hasn't moved.
- **Quieter signals**, shown as bands rather than alarms: turns taken, tokens, time, cost, size of the diff, refusals, give-ups. A model can keep passing while taking twice the turns.
- **What the API said**: the model id in each response and any version fields are recorded, so a change of name is visible.

Honest arithmetic: with 30 runs a night, telling 80% from 60% with reasonable confidence needs about 80 runs on each side, so roughly three nights. With 8 runs a night it takes about ten. The page states the number for the current plan.

## Day one: what it shows before any drift

Five days can't show drift. So on day one it compares arms instead, on the same tasks and the same checkpoint:

- last model against this one (for example the October snapshot of a model against the December one),
- one upstream against another for the same model (for example the cheapest quantized host against a full-precision one), which is the cost against quality question in its plainest form,
- one agent against another (Claude Code against Codex against Gemini CLI), where the connectors allow.

That answers the other question people are asking that week: "where should I move to?". It also fills the page with real data on the first day. Nightly runs start as early in the week as possible so that submission day has four or five real nights behind it.

## The page

One page, served by the perch, for the Owner and for Visitors alike. There is no separate dashboard: the Owner sees the same page with a few controls added. A Visitor should understand it in ten seconds and be able to press something.

### The first screen

Three things, and nothing else above the fold:

- **The canary**, drawn on a perch with no cage around it ("Cage" means only the Sprite where runs happen). Singing: no change. Quiet: a change was detected. Asleep: no runs yet. Press it to hear the Song.
- **One sentence**: "No change in 5 nights across 10 tasks" or "Quiet since 30 Dec: 3 tasks that used to pass now fail".
- **One button**: "Make the model worse" (the drill). Visitors also see "Get your own Canary" beside it, which opens a small panel with the install command and a copy button.

### Below it

- **The evidence**, as one unit: pass rate by night for each arm with the baseline as a band, and under it the grid, tasks down and nights across, a square per run coloured by outcome.
- **Compared**: a small table of pass rate, median time and median cost. Each arm is shown as what it is, with its door ("Claude Code 2.1.286 · deepseek-v4.1-flash-1214 · via OpenRouter (StepFun)"); the word "arm" doesn't appear on the page.
- **How it works, and how it's kept honest**: the Sprites table below, what is measured, through which door, tonight's budget, and how many nights a change would take to confirm.

Clicking a square opens that run in a side drawer: the request, the transcript, the diff, the test output and the cause. The Visitor never leaves the page.

How it was built (ticket 13, 28 December 2026):

- Each arm has its own small chart with its own grid under it, one column a night in both, so three bands never lie over each other and no colours are needed to tell the arms apart.
- The band is the baseline's pass rate with 10 points either side, the least a change has to be. It appears once the baseline is in. One night outside it is not a verdict: that is still decided over seven nights.
- Compared counts every run except those filed as ours.
- Machine output (diffs, test output) is in the system's fixed-width face; everything else is in one typeface.

### Try a model

An Owner control: pick any model the Owner's connectors offer, and Canary runs it on the proven tasks straight away, on the same checkpoint as everything else. The squares fill in live, as in the drill, and the model joins the Compared table. It answers "should I switch?" without waiting for a night. The cost is shown before it runs and counts against the budget.

How it was built (ticket 20, 28 December 2026):

- **It is at `/models` on the Owner service.** The Owner picks a model, sees what it would cost through each upstream, and presses "Try it". Nothing is kept or spent before that.
- **What is offered** is every model on OpenRouter's list that can use tools and that the connector can serve in Anthropic's format: 310 of 491 that day. Aliases (`~…-latest`) and OpenRouter's own routers are left out, because they choose another model as they please.
- **A model is asked for by its dated id**, such as `qwen/qwen4-35b-a3b-20261203`. OpenRouter answers with the undated id either way (seen with three models), so if an undated name moved to a new snapshot, no answer would show it.
- **The upstream proposed** is the cheapest that says it serves the model at 8 bits or more, at its usual speed. Failing that, the cheapest that doesn't say; failing that, the cheapest. The Owner can pick any other that is up and can serve an agent. An upstream whose name also covers another of the same provider's at a different precision is left out, since no answer says which of the two it came from.
- **The cost** is a guess from the tokens the first watched arm's runs took, at that upstream's prices. It can be well out: Qwen was put at $0.0005 and cost $0.0024.
- **A try is a night of its own**, with one arm and a limit: what is left of today's budget after the day's runs, drills and tries. Tasks that don't fit are left out, and it stops before a run that would go over. As with drills, it doesn't work the other way: a night later that day still has its whole budget.
- **A tried model isn't watched.** Nights leave it out, the canary's verdict, the Song and the drill take no notice of it, and it doesn't change whose turn a task is. It stays in the evidence and the Compared table, and trying it again adds to its own runs, which are its baseline after seven days.
- **When something else answers**, the run is "ours", and the page says under that agent what answered in place of what, and on which day. That goes for the watched arms too.
- **The direct door is Anthropic's connector only.** Claude Code speaks Anthropic's API, so a model behind OpenAI's or Google's own connector can't be tried. Anthropic's list has no prices and its answers no cost, so both come from the prices OpenRouter lists for Anthropic itself, and a model that OpenRouter doesn't list isn't offered. OpenRouter must be connected as well, for those prices and for Canary's own agent. **Not tried for real**: no Anthropic connector is connected on this account.
- **Tried on two real Sprites** (since destroyed), on the hand-written task in `tasks/durations-with-days`, one run each:

| Model | Upstream | Outcome | Time | Cost |
|---|---|---|---|---|
| `deepseek-v4.1-flash-1214` (Current) | StepFun, 8-bit | passed | 10.5 s | $0.00083 |
| `deepseek-v4.1-flash-1017` (Previous) | StepFun, 8-bit | passed | 11.1 s | $0.00090 |
| `deepseek-v4.1-flash-1214` (Cheapest) | PrimaLabs, 4-bit | passed | 10.4 s | $0.00133 |
| `qwen4-35b-a3b-20261203` | Io Net, 8-bit | passed | 33.4 s | $0.00238 |
| `inkling-2-mini-20261120` | PrimeIntellect, 4-bit | passed | 18.6 s | $0.00702 |
| `llama-3.1-8b-instruct` | CoreWeave, 16-bit | gave up | 5.9 s | $0.01100 |
| `mistral-nemo` | Chutes, 8-bit | gave up | 19.0 s | $0.00048 |

One run each says that these work through Claude Code, not which is better. Everything real in ticket 20, the drill below included, took the key from $4.9935 left to $4.9686.

### The Owner's controls

Shown only to the Owner, on the Owner service's own copy of the page: run now, try a model, add a repository, change the budget, make the page public (shown as a command to copy, since the perch holds no right to do it), and whether Visitors may run the drill. The setup screen is described under [Setup](#setup) and is built from the same parts.

How the first of them were built (ticket 14, 28 December 2026):

- **Run now** starts a night at once: planned, limited to the nightly budget and shown like any other. It is a night of its own, so the scheduled one still comes, unless this one is still going two hours after its time, when the schedule stops asking. Two nights on one day share a column and are judged as one. If OpenRouter isn't connected the Owner gets the link that connects it, and no night is recorded.
- **The budget** is kept in the records. `CANARY_BUDGET` is only what it is until the Owner first changes it. A night under way keeps the budget it began with.
- **The run time** is kept by the schedule alone, like the time zone, so the page can't show a time that isn't the real one. The perch reads it each time the Owner opens the page (about 5 ms) and changes it with `sprite-env automation update canary-night --cron …`. Without a schedule the page says so and offers no run time, since only the Fly CLI can make one with a time zone.
- **Requests from other sites are refused.** A browser signed in to Fly would carry the Owner's login along to a request made by another site's page, the public page included. So the Owner service refuses any action whose `Sec-Fetch-Site` isn't the same origin (or whose `Origin` isn't its own host, where a browser doesn't send that), and no other site can show the page in a frame. The schedule's own request has neither header.
- Tried on one real Sprite (since destroyed), with no cage, so no model was called: the time changed from 02:30 to 08:09 with the zone kept, the schedule's own request started a night on the changed budget, and both services answered 302 to Fly's login from outside. Pressing the controls in a browser through Fly's login was not tried.

### The look

- Near-monochrome. Canary yellow is the only accent, and belongs to the bird and the primary button. Outcome colours in the grid are muted so they don't compete.
- One typeface. No gradients, glows or badges. Light and dark, following the system.
- The first screen and the drill are designed for a phone first. The grid may scroll sideways there; the grid and the run drawer are designed for a desktop.
- Hand-written HTML, CSS and SVG. No framework, no build step.

Our own Canary, made public, is the landing page and the demo. There is no separate marketing site.

### The drill

A button: **"Make the model worse"**.

It secretly swaps one arm to a much weaker model and runs three quick tasks live, about two minutes. The squares fill in as they finish, the rate falls out of the band, and the canary stops singing. Then it puts the model back. The first square should appear within about 20 seconds.

The Owner can always run it; it is their money. Visitors can run it only if the Owner allows. On our own Canary they can: one drill at a time, a handful a day, and a recorded replay when the limit is reached or the budget is spent.

How it was built (ticket 17, 28 December 2026):

- **The arm in the records is never changed.** The drill runs a copy of the first arm with another model in it, so there is nothing to put back that a crash could leave undone.
- **A drill has its own address**, `/drills/<id>`, laid out like the first screen: the canary, one sentence, the band with the rate after each run, and the three squares. The page itself goes on showing the real verdict meanwhile. Pressing the button during a drill leads to the one under way.
- **The tasks** are the quickest of those the real model usually passes, repeated when there are fewer than three. The agent gets twice the time the real model usually takes on that task, and at least 30 s. So a drill on slow tasks is slow too: keep two or three small tasks among those watched. The button appears once there are runs to hold a drill against.
- **Quiet here means the rate is under the band**, more than 10 points below the baseline, or below the arm's pass rate so far while no baseline is in. Three runs are too few for the statistical test, and the drill says that it isn't a verdict.
- **The weaker model** is chosen by the Owner from a short list of small models in [src/perch/arms.ts](src/perch/arms.ts), each with its pinned upstream, so it can't be a frontier model. The first is `mistralai/mistral-nemo` through Io Net. Models, upstreams and prices ($0.02 to $0.05 per million tokens in) were read from OpenRouter's public list on 28 December. **The first was drilled for real** on 28 December (ticket 20): three runs, all failed after one turn with nothing changed, the first square after 11.3 s, Quiet, all three in 31.7 s and for $0.00104. Through other upstreams, Llama 3.1 8B failed the same task too, and Qwen4 35B and Inkling 2 Mini passed it, so those two make a poor drill on a task this small.
- **Visitors** may press the button only once the Owner allows it (off at first), five times a day. They also need room in the day's budget: what the day's runs and drills cost, and $0.03 for the next drill, must fit in the nightly budget. A night doesn't make room for drills made earlier that day, so in the worst case a day costs the budget twice over. The Owner's own drills are never limited.
- **The replay** is the last drill that made the canary go quiet, or the last finished one if none did, at the speed it went. It says that it is a replay, of which day, and why. Visitors also get it while the cage is busy or OpenRouter can't be reached. Until a drill has finished there is none, and the page says so; so run one before making the page public.
- Tried on two real Sprites (since destroyed), with a script that works for 6 s standing in for the coding agent, so no model was called: the first square was "still going" at once and filled in after 12.9 s, when the canary went quiet; all three took 38 s.

### Why this needs Sprites

| Canary needs | Sprites give |
|---|---|
| The same computer for every run and every arm | Checkpoint once, restore in under 4 seconds |
| A sign-in for the Owner without writing one | A private service behind Fly's own login, beside a public one |
| A Canary of your own, not a seat on ours | Two Sprites in your organisation, made by one script |
| Ten coding agents ready to compare | Preinstalled on every Sprite, pinned by the checkpoint |
| An unattended agent with all permissions off, kept away from your code and keys | Its own Sprite, no GitHub connector, network limited to package registries |
| Model keys that the measured agent can't read | Connectors: the key never enters the Sprite |
| To cost nothing between nights | Sleeps when idle, woken by its own schedule |
| A real project's database and services | Docker inside the Sprite, kept in the checkpoint |

## Records

One SQLite file on the perch, checkpointed after each night.

| Table | Holds |
|---|---|
| `repos` | Repository, how to install it, how to test it, the cage checkpoint |
| `tasks` | Commit, parent, request (original and tidied), test command, checkpoint |
| `proofs` | Per task made from a commit: state, what was found, what the tests printed, and the task's files once proven |
| `arms` | Agent, version, model, door, pinned upstream if the door is a router, the id it answers with, settings, kind (frozen, latest, bare), whether the Owner only tried it |
| `nights` | When, budget, which runs were planned, whether it finished |
| `songs` | Per night: the words it says, and the audio |
| `runs` | Task, arm, night, outcome, cause, turns, tokens, seconds, cost, model id and upstream provider reported |
| `artifacts` | Per run: transcript, diff, test output |
| `verdicts` | Per night and arm: rates, the comparison, singing or quiet, why |
| `setups` | What the Owner started at the end of setup: repository, chosen commits, limit, how far it came, its first comparison |
| `drills`, `drillRuns`, `drillArtifacts` | Each drill: who asked, the two models, the baseline, the plan, how it ended; and its runs, kept apart from the real ones |
| `settings` | Budget, the drill's weaker model, whether Visitors may run the drill. The run time is kept by the schedule |

## The repository

Bun 1.4 is on every Sprite, with a web server and SQLite built in, so the whole thing can have no dependencies to install.

```
canary/
  spec.md
  README.md
  src/
    perch/        the agent, schedule, statistics, the two HTTP services
    cage/         the script that runs one task and writes a result file
    page/         the page and the setup screen: HTML, one CSS file, one script
  tasks/          example tasks for the demo
  scripts/        the install script: the two Sprites, the grants, the schedule
  docs/adr/       decisions
  GLOSSARY.md     the words
```

## What must be proven first

None of these has been proven unless its entry says so. Any one failing changes the design, so they come before any real building.

1. **A coding agent runs unattended through the OpenRouter connector.** Claude Code with its base URL set to the connector's `gateway_base_url` and no real key. If it won't, try Codex the same way; if neither will, the Bare arm becomes version one. **Proven on 28 December 2026** with Claude Code, which version one ships with; see [below](#items-1-3-4-5-and-11-claude-code-through-the-openrouter-connector).
2. **The perch can restore and exec into the cage** by grant, and a run longer than 10 minutes survives as a background job with polling. **Proven on 28 December 2026**; see [Item 2](#item-2-the-perch-drives-the-cage).
3. **Connector access by label** reaches the cage and its forks, and the cage really can't see GitHub. **The cage half is proven, 28 December 2026**: OpenRouter reached it and GitHub answered 403. **The label half too, except for forks**: GitHub and Deepgram now refuse a Sprite without the label `perch`, and a Sprite carrying it reached both listings and read repositories through GitHub (ticket 09). Forks are untested. [Details](#items-1-3-4-5-and-11-claude-code-through-the-openrouter-connector).
4. **The agent works with the network denied**: whether Claude Code tolerates its other hosts being unreachable. **Proven on 28 December 2026**: every host denied and none needed. [Details](#items-1-3-4-5-and-11-claude-code-through-the-openrouter-connector).
5. **Tokens and cost can be read** from the agent's output. **Proven on 28 December 2026**, from the stream events; Claude Code's own cost total is wrong. [Details](#items-1-3-4-5-and-11-claude-code-through-the-openrouter-connector).
6. **Repository contents through the GitHub connector**, given the redirect to another host. **Proven on 28 December 2026**; see [Item 6](#item-6-repository-contents-through-the-github-connector).
7. **Deepgram text-to-speech through its connector.** **Proven on 28 December 2026**; see [Item 7](#item-7-the-song-through-the-deepgram-connector).
8. **A task can be proven and run end to end** on one real repository, by hand, before anything is automated. **The proving half is proven, 28 December 2026** (ticket 08): on real Sprites, one commit of `paste` was proven and one rejected because its tests pass without the fix. A real agent has not attempted such a task yet.
9. **One perch serves a public page and a private Owner service**, the private one behind Fly's login. If it can't, the Owner's controls need a secret set at install. **Proven on 28 December 2026**; see [Item 9](#item-9-a-public-page-beside-a-private-owner-service).
10. **The install script works on an organisation that has never seen Canary**, with only the dashboard step left to the Owner. **Neither proven nor failed yet, 28 December 2026** (ticket 16): it worked from nothing in the Owner's `personal` organisation, with no Sprites or grants of Canary's there, but the connectors were already connected, so the dashboard step hasn't been seen. A clean organisation is still to be tried.
11. **A pinned route through the OpenRouter connector**: that a request can name one upstream provider with fallbacks off, that it fails rather than being answered elsewhere when that upstream can't serve it, and that the response reports which upstream answered. If pinning can't be had, the Owner connects a provider's own connector and the arms use the direct door. **Proven on 28 December 2026** for StepFun at 8-bit, both snapshots. [Details](#items-1-3-4-5-and-11-claude-code-through-the-openrouter-connector).

### Items 1, 3, 4, 5 and 11: Claude Code through the OpenRouter connector

Proven on 28 December 2026, except for connector access by label (item 3), from one Sprite standing in for the cage (`canary-t04-cage`, since destroyed), named `canary-…`, with the network denied from before the agent first started. **Version one ships with Claude Code** (2.1.286, as found on the Sprite). Codex wasn't needed or tried, and Bare stays the fallback.

The job: a one-line bug in `sum.js` with a failing Bun test. It was run on a fake gateway first, then twice for real.

| | First | Second |
|---|---|---|
| Tests before, after | fail, pass | fail, pass |
| Time | 3.7 s | 4.9 s |
| Turns (`num_turns`), model responses | 5, 4 | 5, 4 |
| Tokens: input not cached, input from cache, output | 16,153, 46,080, 283 | 16,150, 46,080, 277 |
| Cost | $0.00135 | $0.00135 |
| Model id, upstream reported | `deepseek/deepseek-v4.1-flash-1214`, StepFun | the same |

These are toy jobs; ticket 06 measures a real task. Each response starts from about 15,500 tokens of Claude Code's own prompt and tools, mostly cached after the first. All of ticket 04's real calls came to $0.0027: the key read $5.0000 left before and $4.9973 after. That matches the sum of the costs in the outputs; the small pinning requests below came to about a thousandth of a cent.

**The settings.** `$O` is the OpenRouter connector's `gateway_base_url`, with nothing added; Claude Code adds `/v1/messages` itself. The token is the literal word `none`, so that Claude Code doesn't ask for a login; the gateway supplies the real key.

```sh
M=deepseek/deepseek-v4.1-flash-1214
export ANTHROPIC_BASE_URL=$O ANTHROPIC_AUTH_TOKEN=none ANTHROPIC_API_KEY=
export ANTHROPIC_MODEL=$M ANTHROPIC_DEFAULT_OPUS_MODEL=$M ANTHROPIC_DEFAULT_SONNET_MODEL=$M \
  ANTHROPIC_DEFAULT_HAIKU_MODEL=$M CLAUDE_CODE_SUBAGENT_MODEL=$M
export CLAUDE_CODE_EXTRA_BODY='{"provider":{"only":["stepfun/fp8"],"allow_fallbacks":false}}'
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 CLAUDE_CODE_MAX_OUTPUT_TOKENS=4000 CLAUDE_CODE_MAX_RETRIES=1

timeout 100 claude -p "<request>" --model $M --max-turns 8 \
  --output-format stream-json --verbose --include-partial-messages \
  --dangerously-skip-permissions --setting-sources project,local --strict-mcp-config \
  </dev/null >stream.jsonl 2>err
```

- `CLAUDE_CODE_EXTRA_BODY` is what carries the pin. OpenRouter's guide says Claude Code can't send `provider`, but this version adds the object to every request the job made, as the fake gateway's log showed. Requests from Claude Code's own subagents weren't tried. It isn't a documented promise, so check the upstream of every response, and check this again if the pinned version changes.
- `--setting-sources project,local` leaves out the Sprite's own hooks and `CLAUDE.md`, which would add their text to the request.
- The limits (8 turns, 100 s, 4,000 output tokens, 1 retry) are for this toy job. Ticket 06 should choose larger ones.
- Claude Code prints `unrecognized_model` to standard error. It is harmless.

**Pinning** (small requests straight to `$O/v1/messages`, with thinking off for the December snapshot, unless said otherwise):

| `provider.only`, with `allow_fallbacks: false` | Result |
|---|---|
| `stepfun/fp8`, December snapshot, streamed and not | 200, `provider: "StepFun"` |
| `stepfun/fp8`, October snapshot | 200, `provider: "StepFun"` |
| `deepinfra/fp8` | 200, `provider: "DeepInfra"` |
| `stepfun/fp4`, which StepFun doesn't serve | 404 "No allowed providers are available", though dozens of others serve the model |
| `anthropic`, which doesn't serve this model | the same 404 |
| `stepfun/fp4`, through Claude Code | stops in under a second, exit 1, nothing changed, nothing charged |

An upstream that is pinned correctly but is down at that moment was not seen. The response names the upstream but not its quantization, so the 8-bit part rests on the request.

**Reading the numbers** from `stream.jsonl`, one JSON object a line:

- **Turns**: `num_turns` in the last line, whose `type` is `result`.
- **Upstream and model id**: `event.message.provider` and `event.message.model` in each `stream_event` line whose `event.type` is `message_start`. Check every one, not only the first.
- **Tokens and cost**: `event.usage` in each `stream_event` line whose `event.type` is `message_delta`; add up `cost`, `input_tokens`, `cache_read_input_tokens` and `output_tokens`. These lines need `--include-partial-messages`.
- **Never use `total_cost_usd`**, or `--max-budget-usd`, which presumably goes by the same estimate (not tested). Claude Code doesn't know this model's price and said $0.111 for a run that cost $0.00135, 82 times the real cost.
- **A refused route**: the `result` line has `is_error: true`, `terminal_reason: "api_error"` and `api_error_status: 404`, but `subtype` still says `success`. Its text blames the model's name. File this as "ours".

**The network.** The policy was `{"rules":[{"domain":"*","action":"deny"}]}`. `api.anthropic.com`, `openrouter.ai` and `api.github.com` did not resolve, and the job needed no host allowed. The gateway at `sprite.internal` stays reachable.

**GitHub.** From the same Sprite, GitHub and Deepgram through the gateway both answered 403, "sprite name must start with 'perch'", and the connector list showed them as restricted. No key or token was in its environment.

**Changed since, for the perch.** That message showed the two connectors limited to Sprites whose *name starts with* `perch`, which would have refused `canary-perch` too. Later on 28 December (ticket 06) Sprites named `canary-t06-perch` and without the label were refused with "sprite is missing required labels: perch", so the limit is now by *label*. A Sprite that carries the label `perch` is let in: `canary-t09-perch` read repositories through GitHub on 28 December (ticket 09), while a cage beside it without the label was still refused. Whether a fork of the cage keeps the same access is untested.

### Item 2: the perch drives the cage

Proven on 28 December 2026 on real Sprites (since destroyed): one perch and two cages, made twice. No API token was given to any of them.

**Grants.** Three, one each for `sprite.exec`, `sprite.restore` and `sprite.checkpoint`, from a perch label to a cage label:

```sh
fly sprites create <perch> -o <org> --label <perch label> --skip-console
fly sprites create <cage> -o <org> --label <cage label> --skip-console
for a in exec restore checkpoint; do
  fly sprites grants create <grant>-$a -o <org> --service sprite.$a --source-label <perch label> --target-label <cage label>
done
```

They worked from inside the perch straight away. A second Sprite created later with the cage label could be exec'd into, checkpointed and restored without touching the grants. An exec aimed at a Sprite without the cage label (the perch itself) got `403 forbidden`.

**What was measured**, from inside the perch:

| Action | Time |
|---|---|
| Exec into a cage that is awake | 14 to 25 ms |
| Exec that wakes a sleeping cage | 1.4 to 1.7 s; 3.3 s after a cold stop (tried once) |
| Checkpoint | 0.4 to 0.6 s; 1.6 s when it had to wake the cage |
| Restore | 1.1 to 1.8 s over 8 restores |
| First exec after a restore | 0.1 to 0.5 s |

These cages were nearly empty. A cage holding a repository and its dependencies may take longer.

**Rules for the Cage driver:**

1. **Wake the cage, then restore.** Restoring a sleeping cage failed with `409 sprite_not_running` both times it was tried, and left the cage in state `failed`: the next exec timed out after 40 s with a 502, and the platform restarted the cage 103 and 115 s after the restore. An exec that sets a keep-awake hold, then the restore, worked all four times, once with a network policy on the cage. A checkpoint does wake a sleeping cage.
2. **Read `exit_status` from the JSON.** `sprite-env sprite exec` exits 0 even when the command in the cage failed (tried with 7) or timed out. A timeout is reported as `"type":"error"` with the code `exec_timeout`. With `--no-stream` the answer is one JSON object with `exit_status`, `stdout`, `stderr` and `truncated`.
3. **Name checkpoints afresh.** The caller names them, and using a name again gets `409 checkpoint_already_exists`. A checkpoint that answers with a 502 may still have been made: one tried while the cage was `failed` was. A restore takes the name the caller gave, not the long `cp:…` id in the answer.
4. **Keep each exec small** (found in ticket 06). `sprite-env` doesn't pass standard input on. One argument of 8,000 bytes was accepted and one of 16,000 refused (`invalid_argv`), while 20 arguments of 4,000 together were fine. 500,000 bytes of output came back whole; 900,000 broke the perch's bridge (`bridge_error`, then `sprite-env` stopped answering, though later execs worked). The driver sends files as compressed base64 in arguments of 8,000 bytes, ten to an exec, and reads results 250,000 bytes at a time.
5. **Start a run's job detached, under a hold**, and have it write its result to a temporary file and rename it, so a result file is always complete:

```sh
sprite-env sprite exec <cage> --no-stream -- sh -c \
  'sprite-env keep-awake --for 15m; setsid nohup sh ~/job.sh >/dev/null 2>&1 </dev/null &'
```

**Long jobs.** A job of 660 s under a 15-minute hold, in a cage nobody connected to until it had ended, ran without a pause, and its result was read afterwards. That is past both the 30 s idle timeout and the 10-minute exec limit. A 70 s job was also polled for its result file every 10 seconds while it ran, and the file appeared only once the job had ended.

**Without a hold** the job is paused, not killed. The cage idled after about 32 s and kept the job in memory; its process was still there at the next exec. In a second cage, whose network policy allowed only package registries, a 50 s job was followed to the end: it lost 17 s, carried on when woken, and finished. The clock goes on while the job is paused, so a run's time and any time limit would be wrong: hold the cage for every run.

**Across a restore.** A hold survives, with the same end time, and still works: a 60 s job started after a restore ran through on the hold set before it. Running jobs don't survive: the cage reboots, and files changed since the checkpoint go back. So a restore also clears away whatever the last run left running, but the driver should set a new hold for each run rather than trust what is left of the old one. The cage's network policy also still applied after a restore.

**With the network denied**, tested in ticket 06 on 28 December 2026: a job of 660 s, started by the Cage driver under a 13-minute hold in a cage whose policy denied every host, ran without a pause (it wrote the time every 10 s and no gap was longer) with nobody connected to that cage until it had ended.

### Item 6: repository contents through the GitHub connector

Proven on 28 December 2026 from two real Sprites (since destroyed), a perch and a cage, on private repositories of the Owner's except where a public one is named. Every call was a read. `$G` is the connector's `gateway_base_url`, taken from `http://sprite.internal/v1/gateway/list`; no key or authorization header is needed.

| What | Request | Measured |
|---|---|---|
| Recent commits | `GET $G/repos/<owner>/<repo>/commits?per_page=30` | 0.4 s |
| Files each changed, with line counts | `GET $G/repos/…/commits/<sha>`, one per commit | 30 commits in 1.2 s, 8 at once |
| Tree at the parent, by tarball | `GET $G/repos/…/tarball/<parent>`, following the redirect | 3.9 MB in 0.6 s |
| A whole tree, through the API (public `Seldaek/monolog`, newest commit) | `GET $G/repos/…/git/trees/<tree>?recursive=1`, then `GET $G/repos/…/git/blobs/<sha>` for each file | 267 files in 3.0 s, 16 at once |
| Patch | `GET $G/repos/…/commits/<sha>` with `Accept: application/vnd.github.patch` or `.diff` | 0.2 s |
| Pull request for a commit | `GET $G/repos/…/commits/<sha>/pulls` | 0.3 to 0.4 s; title and body returned |
| Issue or pull request by number | `GET $G/repos/…/issues/<number>` | 0.2 to 0.3 s; a pull request has a `pull_request` field, an issue doesn't |

**The tarball works.** The gateway doesn't follow the redirect. It passes back GitHub's 302, whose address on `codeload.github.com` carries a short-lived token, and the perch's own client fetches that directly (`curl -L`). The perch's network was open; if it is ever limited, it should need `codeload.github.com` allowed. The redirect address must not be logged.

**But a tarball isn't always the whole tree.** GitHub leaves out files the repository marks `export-ignore`, and still answers 200. For the public `Seldaek/monolog`, 138 of 267 files were missing, including all of `tests/`. Reading the same tree through the API and rebuilding it in git's object store gave exactly git's tree hash; it was not written out as files or handed to the cage. So:

1. Unpack the tarball, `git init`, `git add -Af .`, and compare `git write-tree` with `tree.sha` from `GET $G/repos/…/git/commits/<parent>`.
2. If they differ, build the tree through the API and compare again.

Across 40 recent commits in two private repositories, the tarball of the first parent matched every time.

**Which patch to ask for.** Each patch was applied to its first parent and the result compared with the commit's own tree:

| | `.patch` | `.diff` |
|---|---|---|
| 27 ordinary commits | 27 right | 26 right; 1 failed, because `.diff` leaves out the contents of binary files |
| 13 merge commits | 8 right, 4 failed, 1 applied cleanly and gave the wrong tree | 11 right, 2 failed on binary files |

For a merge, `.patch` is the branch's own commits one after another rather than the change against the first parent. Use `.patch` for a commit with one parent and `.diff` for a merge, and compare the tree hash after applying either. A merge that changes binary files needs another way, such as comparing its two trees; that was not tested.

**Handing it to the cage.** The perch put the tarball in a folder and served it from its own private HTTP service (a few lines of `Bun.serve` that answer for two file names and nothing else), with one grant:

```sh
fly sprites create <perch> -o <org> --label <perch label> --skip-console
fly sprites create <cage> -o <org> --label <cage label> --skip-console
echo '{"rules":[{"domain":"*","action":"deny"}]}' | fly sprites network-policy set -o <org> -s <cage> --yes --file -
fly sprites services register -o <org> <perch> <service> --port 8095 -- /opt/s2-default/bin/bun /tmp/files.ts
fly sprites grants create <grant> -o <org> --service <service> --source-label <cage label> --target-label <perch label>
```

The cage, with its network denied, fetched `http://<service>--<perch>.sprite.internal/parent.tgz`: 526 KB in 0.07 s. Its tree hash was exactly git's after unpacking, and again after applying the patch. Before the grant the same request failed; with no login from the internet the service answered 302. The tarball has no `.git` folder, history or credential in it.

**The cage could still reach GitHub during this proof**, though the hand-over didn't use it. The connector was still open to every Sprite, so the cage's `GET /user` through it got 200 even with its network denied. Denying the network doesn't close a connector; limiting GitHub does: later that day a cage got 403 (item 3). The perch reading GitHub under a limit is untested.

**For the tickets that build on this**

- The patch is the answer. The grant stays open while the agent works, so the perch must not serve the patch, or the commit's tests, until the agent has finished. In the proof it answered 404 until released.
- Commit details carry the file list ticket 07 needs, at one request per commit. The connector allows 2,000 requests a minute and GitHub's own answers gave a limit of 5,000 an hour.
- Not tested: a commit that closes an issue, since a search of the Owner's repositories found none; reading an issue by number was. A GraphQL query (`POST $G/graphql`) for a commit's pull request and the issues it closes was answered, with an empty list of issues. Also not tested: symlinks, submodules and Git LFS files. The tree hash would show a missing file but not fetch it.

### Item 7: the Song through the Deepgram connector

Proven on 28 December 2026 from one real Sprite (since destroyed), `canary-t19-perch`, carrying the label `perch` that the connector asks for. No key was on it.

**The settings.** `$D` is the connector's `gateway_base_url`, taken from `http://sprite.internal/v1/gateway/list?provider=deepgram`; no authorization header is needed.

```sh
curl -X POST "$D/v1/speak?model=aura-2-thalia-en&encoding=mp3" \
  -H 'content-type: application/json' --data '{"text":"No change in 5 nights across 10 tasks."}' -o song.mp3
```

**What was measured.** Each answer was 200, `audio/mpeg`, at 6,000 bytes a second of speech:

| Words | Speech | Took |
|---|---|---|
| Singing, three agents each named in full | 28.9 s | 9.7 s |
| Singing, what the agents share said once | 19.8 s | 6.7 s |
| Quiet, with a drop and one flipped task | 22.8 s | 7.6 s |
| Singing, sent by Canary's own code, with the door named | 19.0 s | 6.3 s |

The first three were transcribed through the same connector, and the words and figures came back right, apart from the spelling of names and "v4.1", which came back as "v four zero point one" or "v forty point one". "4.1" alone was right, so the Song leaves the "v" out. The fourth wasn't transcribed. Nobody has listened to one yet.

The Quiet one gave the night's figures as one total. Each agent's are now given, so it runs a few seconds longer, and longer again when several agents drop at once. That is over the 20 seconds aimed for.

- The gateway hands the audio over only once all of it is made, and waits at most 120 s for Deepgram.
- Not tested: very long words. If Deepgram refuses them, that night has no Song.

### Item 9: a public page beside a private Owner service

Proven on 28 December 2026 on one real Sprite (since destroyed), flyctl v0.5.42.

**The settings that worked.** The page is the service named `http`, because that one also gets the Sprite's short address. The controls are a second service named `owner`. Each needs its own port:

```sh
fly sprites services register -o <org> <perch> http  --port 8080 -- <page command>
fly sprites services register -o <org> <perch> owner --port 8081 -- <owner command>
fly sprites config update -o <org> <perch> --url-auth public   # make the page public
fly sprites config update -o <org> <perch> --url-auth sprite   # make it private again
fly sprites config update -o <org> <perch> --private-service owner   # already the default; --public-service would open it
```

**Addresses.** Every HTTP service has `https://<service>--<sprite>--<cluster>--<org>.sprites.app`. The `http` service also has `https://<sprite>-<suffix>.sprites.app`. The switch covers both.

**What was seen**

| Case | Result |
|---|---|
| Both services as first registered, no login | Both private: 302 to Fly's login at `sprites.dev/auth/sprite` |
| `http` public, no login | `http` answers 200 on both its addresses; `owner` still 302 |
| `owner` with no login: GET, POST, OPTIONS | 302. The one with a made-up bearer token: 401. None of them reached the service, by its own log |
| The page's address with an `owner` Host header | 302 |
| `owner` opened in the Owner's browser with their Fly login | Answered, confirmed by the Owner and by the service's log |
| `owner` public with `http` private, then back | Works, so the two switches are independent |
| Registering `http` again while public | Still public, so an install that registers it again should leave the choice alone |

A switch took effect 0.5 to 2 seconds after the command returned. The two commands that were timed took about 6 seconds each.

**Who can switch it.** Anyone holding the organisation's authority outside the Sprite: the Fly CLI signed in as the Owner (`--url-auth` for `http`, `--public-service` and `--private-service` for any other), or `PUT /v1/sprites/<perch>` on the Sprites API with `{"url_settings": {"services": {"<service>": {"auth": "public"}}}}` (`"sprite"` for private). The platform records a public service as a grant whose id starts `url-public-`. From inside the perch, the same change sent to the Sprites API without a token got 401, `sprite-env` has no command for it, and Fly's own instructions on the Sprite say nothing inside can do it. The perch can read its state: `sprite-env services get http` gives `exposure`, seen as `authenticated` while private and `public` after the switch.

**Recommendation: "Make public" is a command the Owner runs.** The control shows whether the page is public now, read from `exposure`, and the one command that changes it, with a copy button. It isn't a button that acts, because the perch would then have to hold, or reach through a Custom API connector, a Sprites token able to change it, and the same change can also open the Owner's controls. That route was not tested.

**For the tickets that build on this**

- The page must read `exposure` rather than keep its own "is public" setting, which could disagree with the platform.
- The two services are two addresses. For the Owner to see the page with controls added, the `owner` service should serve the page itself. Whether a signed-in browser could call `owner` from the public page was not tested, so ticket 14 should refuse requests from another origin.
- Fly passes the service no name or email for whoever signed in. `owner` knows only that Fly let them in, and by Fly's documentation that means any admin of the organisation, not only the Owner.
- Don't tell Visitors from the Owner by header: `x-sprite-public-internet` was present on the page's long address and absent on its short one.

## Build plan

Deadline: 13:30 IST on Saturday 2 January. Aim to submit on the evening of Friday 1 January.

| Day | Work |
|---|---|
| Sun 27 | Connect GitHub, a model connector and Deepgram. Prove items 1 to 4 and 9 |
| Mon 28 | Task maker: candidates, start state, check, proof. Cage build and checkpoint. One run by hand, then scripted |
| Tue 29 | Schedule, records, arms. Backfill two models on ten tasks. **Start nightly runs** |
| Wed 30 | Statistics and verdicts. The page: canary, sentence, evidence, compared, run drawer |
| Thu 31 | The install script and the setup screen. The drill. Try a model |
| Fri 1 | The Song. Install on a clean organisation. README with the Sprites table, video, post, submit |

### If time runs short, cut in this order

1. Try a model.
2. Adding a second repository.
3. Other vendors' agents: ship Claude models only, two versions.
4. The outcomes-only view: a Canary on a private repository simply can't be made public.
5. Live proof in the setup screen: show the result when it's done instead.
6. The Song.

Never cut: proving tasks, the restore before every run, the statistics, the drill, the install script.

### Left for after version one

Cut on 27 December to make room for install and setup:

- The second lane (a forked cage, so two arms run at once).
- The Latest arm.
- The log repository.
- The push or email message.
- "Try your repo" as a feature for Visitors. Listing a repository's candidate commits is now the second and third steps of setup.

### If there's time left

- The Bare arm alongside Frozen.
- Refusal probes: requests you've had refused before, checked only for whether the agent attempts them.
- A weekly summary.

## The demo

Ninety seconds:

1. "Did it get worse, or is it me?" Show the Hacker News front page.
2. One command. Two Sprites appear, and the setup screen opens behind the Fly login.
3. Setup: pick a repository, and Canary lists the commits that make good tasks and proves them.
4. A run: restore, the agent working, the test going green.
5. The page: five nights, singing. Two models side by side.
6. Press "Make the model worse". The squares go red, the canary goes quiet.
7. The Sprites table. "The same computer, every night. Only the model can have changed. Get your own."

### What our own Canary watches

The demo needs the Owner's own public repositories, so every transcript and diff can be opened. A first pass over them on 27 December, counting commits that changed code and tests together in at most 8 files (before the line limit and before proof):

| Repository | Language | Such commits |
|---|---|---|
| `alfred-workflows` | Python | 13 |
| `paste` | Go | 6 |
| `blurt` | Shell | 5 |
| `industry-copilot` | TypeScript | 4 |
| `alfred-workflows` and `paste` together | | 19 |

**`alfred-workflows` can't be used as it is** (found on 28 December, ticket 09). Three of its four test scripts run a macOS program (`Exec format error` on Linux); only `alfred-pr-review` passes. `paste` builds in the cage: `go mod download`, then `go test ./...`, which takes about 30 seconds. So start with `paste`, and expect to need a second repository.

**`paste` has no candidates under the size limits** (found on 28 December, ticket 08): of its 16 commits, 14 are too big, one is the first and one changed no tests. The proof itself works on it: `5b27f2b` (10 files, 250 lines outside tests) failed 3 of 3 without the fix and passed 3 of 3 with it, in 130 s for all six. So the demo needs another repository, or larger limits.

That is thin for ten proven tasks from one repository. The first plan was `alfred-workflows`, then `paste`. If proof leaves fewer than ten, add one small well-known open-source project and say so on the page.

**Arms and money.** Our own Canary has about $3 of OpenRouter credit for the build and the demo together, on a key meant to be capped at that (its limit read $5 a month on 28 December). So it watches a small, cheap model and never a frontier one. Prices are per million tokens, input then output, read from OpenRouter on 28 December 2026:

| Arm | Model | Pinned upstream | Price | What it answers |
|---|---|---|---|---|
| Current | `deepseek/deepseek-v4.1-flash-1214` | StepFun, 8-bit | $0.075, $0.30 | The one being watched |
| Previous | `deepseek/deepseek-v4.1-flash-1017` | StepFun, 8-bit | $0.075, $0.30 | Did the December update help on this code? |
| Cheapest | `deepseek/deepseek-v4.1-flash-1214` | PrimaLabs, 4-bit | $0.02, $0.10 | Does the cheapest host cost passes? |

- Current and Previous share one upstream at one quantization, so the only difference between them is the snapshot.
- Dated model ids only. An alias such as `~deepseek/deepseek-flash-latest` moves without notice.
- Canary's own agent uses the Current arm's model and upstream.
- Cheapest is asked for as `primalabs/mxfp4`, read from OpenRouter's public list of endpoints on 28 December; first called on 28 December (ticket 20), when it answered as PrimaLabs and passed. It may not be cheaper in practice: it charges $0.018 per million for input from the cache, where StepFun charges $0.0015, and most of a run's input comes from the cache. On ticket 06's measured runs the two come to about the same.
- The nightly budget is $0.40, with tasks rotated to fit.
- **What a run costs, measured** on 28 December 2026 (ticket 06) with the Current arm, on the hand-written task in `tasks/durations-with-days`: two runs, both passed, took 10 and 11 turns, 85,306 and 104,455 input tokens (66,560 and 85,248 of them from the cache), 1,258 and 1,355 output tokens, 10.8 and 11.4 s, and cost **$0.00186 and $0.00196**. The key's own usage rose by the same $0.0038. That is a very small repository with a one-file fix, so expect a real task to cost more. Most of the input is the conversation being sent again each turn, and most of that came from the cache. At this size $0.40 pays for about 200 runs; the budget should be checked again once tasks from a real repository have run (ticket 10).
- The drill's weaker model is a setting. Ours is `mistralai/mistral-nemo` through Io Net, the cheapest that failed when tried (ticket 20). Check it again once the drill's tasks come from a real repository.
- Nothing here says which cheap model is best. Price is on OpenRouter's list; quality on this code is what the Compared table measures, and Try a model can add another cheap candidate (for example `qwen/qwen4-35b-a3b` or `thinkingmachines/inkling-2-mini`, both near $0.02 input) for a few cents.
- If StepFun can't be pinned or stops serving either snapshot, pick another upstream that serves both at the same quantization (DeepInfra and Pearl Research did on 28 December) and record the change.

## Risks

| Risk | What to do |
|---|---|
| Agents won't run unattended through the gateway | Try Codex, then ship the Bare arm |
| Results too noisy with few tasks | Repeats, the 10-point floor, honest "nights to confirm" |
| Model cost | Nightly budget, rotation, small quick tasks for the drill |
| A repository that's hard to install | Start with two or three small well-tested ones; let the agent write `canary.yml` |
| Reads as an attack on a vendor | It isn't one. It measures, and mostly reports "no change" |
| Tasks memorised from public repositories | Prefer commits after the model's cutoff, and the owner's own repositories |
| Three-Sprite limit | Serial runs, two Sprites per Canary, one repository by default |
| Install fails on someone else's account | Try it on a clean organisation before submitting; the script checks for room and for the Fly CLI first |
| An Owner publishes private code by accident | The page is private by default, and shows outcomes only for a private repository |
| Too few good commits in the demo repositories | Two repositories, then one open-source project, named on the page |
| It reads as a developer tool rather than a personal agent | It works for one person on their own code; describe it by that person and their question |
| Only five days of data | A backfill gives a baseline on day one, and the drill shows a drop being caught |

## Changes to this spec

**28 December 2026**

- **The cage's network is set at install, not after the checkpoint.** Nothing inside a Canary can change it, so the cage is built with package registries only and stays that way.
- **`alfred-workflows` is out as the first demo repository.** Most of its tests need macOS.
- **OpenRouter is the default door.** Fly's dashboard has its own OpenRouter connector, which an earlier search of the catalogue missed. Every arm, Canary's own agent and Try a model go through it. The Custom API connector route is dropped. A provider's own connector remains as an optional direct door.
- **Pinning is proven earlier.** Every arm now depends on naming one upstream with fallbacks off, so that proof moved from ticket 20 to ticket 04 (item 11 under "What must be proven first").
- **The cage is woken before it is restored.** Item 2 is proven, and showed why; see [Item 2](#item-2-the-perch-drives-the-cage).
- **A new fallback order.** If Claude Code won't run through OpenRouter, Codex is tried before the Bare arm.
- **Connectors reach Sprites by name prefix.** Each connector is given the prefix `canary-`; with no prefix and no labels it reaches no Sprite. Corrected later that day: see [Models and billing](#models-and-billing) for why GitHub and Deepgram need a label instead.
- **Our own Canary watches cheap models only.** About $3 of OpenRouter credit covers the build and the demo. Its three arms, their pinned upstreams, the prices and the $0.40 nightly budget are under "What our own Canary watches".
- **One model id, many prices.** The same model was listed from about 70 upstreams at prices up to 45 times apart, recorded under "What it costs".
- **Tickets changed to match**: 01 (OpenRouter, the prefix, a key capped at $3), 04 (OpenRouter, pinning, the model to use), 06 (uses the Current arm and records the measured cost), 10 (every arm, not two), 15 (Connect names OpenRouter), 17 (the weaker model is a setting), 20 (no longer carries the router proof).

## Sources

- Hack-mas rules and submission form: https://fly.io/hackmas/
- Sprites connectors: https://fly.io/sprites/ecosystem/
- Sprites documentation: `ssh docs@sprites.dev`, and `/.fly/AGENTS.md` on any Sprite
- Marginlab's Claude Code tracker: https://marginlab.ai/trackers/claude-code
- A regression the tracker didn't show: https://yage.ai/share/claude-code-runtime-regression-en-20260407.html
- Ninety-five days of pass rates: https://dev.to/dylan_brown_4c803aefcfe51/i-tracked-claude-code-and-codex-pass-rates-for-95-days-what-getting-dumber-actually-looks-like-21le
- EvalView: https://pypi.org/project/evalview/
- promptry: https://pypi.org/project/promptry/0.6.0/
- llmci: https://pypi.org/project/llmci/
- ankora: https://pypi.org/project/ankora/
- Hacker News, "Everyone is building something and no one is using anything": https://news.ycombinator.com/item?id=51061881
