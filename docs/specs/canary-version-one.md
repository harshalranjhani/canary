# Canary, version one

Status: ready for an agent to pick up, once the Owner says building may start. Not yet published to an issue tracker (none is configured for this repository).

Background, measurements and sources are in [spec.md](../../spec.md). Words are defined in [GLOSSARY.md](../../GLOSSARY.md). The hosting decision is [ADR 0001](../adr/0001-each-owner-installs-their-own-canary.md).

## Problem Statement

I pay for a coding agent and use it every day on my own repositories. Some weeks it feels worse. I can't tell whether the model changed, the tool changed, or I'm just tired. Public trackers answer for a public benchmark, which the models may have memorised and which doesn't look like my work; at least once a tracker showed "Nominal" while people were reporting a regression. I also can't tell, without a week of trial and error, whether a different model would do better on my code.

There is no tool I can point at my own repository that answers "did it get worse, or is it me?" with evidence, on conditions I can trust to be the same from night to night.

## Solution

Canary is a personal agent that watches my coding agent for me. I install my own Canary onto my own Fly.io Sprites with one command. I pick one of my repositories; Canary finds commits that changed code and tests together, turns each into a Task, and proves each Task is fair before using it. Every Night it restores the Cage to the same checkpoint, hands each Task to each Arm, and checks the result with the commit's own tests. Only the model behind the API can have changed.

In the morning the canary on my page is Singing (no change), Quiet (a change was detected) or Asleep (no Runs yet), with one sentence saying why and every Run open to inspect. I can also try any model my connectors offer against my Tasks straight away. Visitors to a public Canary can see the evidence and press "Make the model worse" to watch the canary go Quiet.

There is no hosted service. Each Owner has their own Canary; ours, made public, is the demo.

## User Stories

### Getting a Canary

1. As an Owner, I want to install Canary with one command from my machine, so that I have my own without reading a setup guide.
2. As an Owner, I want the install to check that the Fly CLI is present and that I have room for two Sprites before it creates anything, so that it doesn't fail halfway.
3. As an Owner, I want the install to create the Perch and the Cage, their labels, the grants between them and the nightly schedule, so that nothing is left for me to wire up by hand.
4. As an Owner, I want the install to end by giving me the address of my setup screen, so that I know where to go next.
5. As an Owner, I want to run the install again to update Canary's own code, so that updating needs nothing new to learn.
6. As an Owner, I want an update to leave the Cage's checkpoint untouched, so that my measurements aren't disturbed by it.
7. As an Owner, I want Canary to run entirely in my own Fly organisation, so that nobody else holds my code, my results or my keys.

### Signing in

8. As an Owner, I want my controls to be behind the Fly login I already have, so that I have no new password to keep.
9. As an Owner, I want Visitors to be unable to reach my controls at all, so that nobody else can spend my budget or change my settings.
10. As an Owner, I want my page to be private until I choose to make it public, so that installing can't leak anything.

### Setup

11. As an Owner, I want setup to be one screen with four steps that reveal in order, so that I always know what's next.
12. As an Owner, I want each step to have a default already chosen, so that I can finish in four clicks.
13. As an Owner, I want to see which connectors are connected and which are missing, so that I know what's stopping me.
14. As an Owner, I want a link straight to the dashboard page that connects each missing connector, so that I don't have to hunt for it.
15. As an Owner, I want setup to notice a newly connected connector without restarting anything, so that I can carry on where I was.
16. As an Owner, I want Deepgram to be optional, so that I can use Canary without a voice.
17. As an Owner, I want to pick one repository from my own GitHub repositories, so that I don't have to type its name.
18. As an Owner, I want Canary to list the commits that would make good Tasks with a one-line reason each, so that I can see why each was chosen.
19. As an Owner, I want the best ten candidates ticked for me, so that I can accept them without reading every one.
20. As an Owner, I want to untick or tick candidates myself, so that I decide what my agent is judged on.
21. As an Owner, I want to see the cost of the first comparison and the nightly budget before anything runs, so that I'm never surprised by a bill.
22. As an Owner, I want to change both figures before pressing Start, so that the spend fits what I'm willing to pay.
23. As an Owner, I want Start to build the Cage and run two Arms on my proven Tasks straight away, so that I see a real comparison within the hour.
24. As an Owner, I want to be told clearly when my repository can't be installed or tested automatically, so that I know it's the repository and not me.

### Tasks

25. As an Owner, I want a Task to start from the repository as it was just before the commit, so that the agent faces what I faced.
26. As an Owner, I want the Task's request to be the commit message plus any linked issue or pull request text, so that the agent is asked what I was asked.
27. As an Owner, I want Canary never to add a hint about the fix when tidying a request, and to keep the original beside it, so that the Task stays honest.
28. As an Owner, I want a Task to pass only when the commit's tests pass and no test that passed before now fails, so that a pass means what it would mean for me.
29. As an Owner, I want each new Task proven three times with no model involved, failing without the fix and passing with it, so that only fair Tasks are used.
30. As an Owner, I want a rejected Task to say why ("its tests pass without the fix", "flaky: passed 2 of 3"), so that I trust the ones that remain.
31. As an Owner, I want to watch proof running beside the candidates during setup, so that I can see the Tasks being earned.

### Nights and Runs

32. As an Owner, I want a Night to run on a schedule at a time I choose, so that results are waiting in the morning.
33. As an Owner, I want the Cage restored to its checkpoint before every Run, so that every Run starts from the same computer.
34. As an Owner, I want the coding agent pinned at the checkpointed version, so that a change in results can't be a change in the tool.
35. As an Owner, I want each Run limited in time and turns, so that one stuck Run can't eat the Night.
36. As an Owner, I want each Run to keep its transcript, its diff, the test output, and its turns, tokens, seconds and cost, so that I can check any result myself.
37. As an Owner, I want the model id the API reported recorded for each Run, so that a change of name is visible.
38. As an Owner, I want every failed Run filed under one cause (refused, gave up, wrong fix, broke something, ran out, ours), so that I can see how it failed and not just that it did.
39. As an Owner, I want Runs that failed because of the environment listed apart and left out of the score, so that Canary's own trouble isn't blamed on the model.
40. As an Owner, I want Canary to stay inside my nightly budget by rotating Tasks, and to run the full set weekly, so that cost is predictable.
41. As an Owner, I want the agent under test to have no GitHub connector and no network beyond what it needs, so that an unattended agent with permissions off can't reach my code or keys.
42. As an Owner, I want to press "run now", so that I don't have to wait for the schedule.

### The verdict

43. As an Owner, I want the canary to be Singing when no change was detected, so that I can stop wondering.
44. As an Owner, I want the canary to go Quiet only when the drop is unlikely to be chance and at least ten points, so that one bad Night doesn't cry wolf.
45. As an Owner, I want a Task that always passed in the Baseline and now always fails flagged by name, so that I see a specific regression even when the overall rate hasn't moved.
46. As an Owner, I want the canary to be Asleep when there are no Runs yet to judge, so that an empty Canary doesn't look like good news.
47. As an Owner, I want one sentence under the canary saying what it found, so that I get the answer without reading a chart.
48. As an Owner, I want to see an Arm getting better as plainly as one getting worse, so that I notice improvements too.
49. As an Owner, I want turns, tokens, time and cost shown as quieter signals, so that I can see a model passing while working twice as hard.
50. As an Owner, I want the page to say how many Nights a change would take to confirm on my current budget, so that I know how much to trust a quiet week.
51. As an Owner, I want a Baseline from the first seven Nights or from a backfill, so that I don't have to wait a week for a comparison.

### The page

52. As a Visitor, I want the first screen to show only the canary, one sentence and one button, so that I understand it in ten seconds.
53. As a Visitor, I want to see pass rate by Night for each Arm with the Baseline as a band, so that I can see whether anything left it.
54. As a Visitor, I want a grid of Tasks by Night with a square per Run coloured by outcome, so that I can see exactly which Runs failed.
55. As a Visitor, I want clicking a square to open that Run in a side drawer, so that I can read the evidence without leaving the page.
56. As a Visitor, I want a table comparing the Arms by pass rate, median time and median cost, so that I can see which does better on this code.
57. As a Visitor, I want each Arm shown as what it is, such as "Claude Code 2.1.286 · deepseek-v4.1-flash-1214 · via OpenRouter (StepFun)", so that I don't need to learn Canary's words.
58. As a Visitor, I want to read what is measured, through which Door, and how it is kept honest, so that I can judge the claim.
59. As a Visitor, I want a table of what Canary needs from Sprites and what Sprites give, so that I can see why it runs there.
60. As a Visitor on a phone, I want the first screen and the drill to work fully, so that I can follow a link from a social post.
61. As a Visitor, I want the page to follow my system's light or dark setting, so that it's comfortable to read.
62. As an Owner, I want the same page as Visitors with my controls added, so that there is one place to look.
63. As an Owner, I want to press the canary to hear the Song, so that I can get the morning report without reading.

### The drill

64. As a Visitor, I want to press "Make the model worse" and watch a weaker model attempt three quick Tasks live, so that I can see Canary catch a drop.
65. As a Visitor, I want the first square to appear within about twenty seconds, so that I don't give up waiting.
66. As a Visitor, I want the canary to go Quiet when the rate falls out of the band, so that I see the whole product work end to end.
67. As a Visitor, I want a recorded replay when the day's limit or budget is reached, so that I still see what it does.
68. As an Owner, I want the model put back after a drill and the drill's Runs kept out of my real record, so that a demonstration never becomes a false alarm.
69. As an Owner, I want to decide whether Visitors may run the drill, and for it to be limited to one at a time and a handful a day, so that strangers can't spend my budget.

### Try a model

70. As an Owner, I want to pick any model my connectors offer and run it on my proven Tasks straight away, so that I can answer "should I switch?" tonight.
71. As an Owner, I want to see the cost before it runs and have it count against my budget, so that trying a model is never a surprise.
72. As an Owner, I want the squares to fill in live and the model to join the Compared table, so that I can read the result beside the Arms I already have.

### Sharing

73. As an Owner, I want to make my page public with one command and private again with another, so that sharing is my choice and reversible.
74. As an Owner with a private repository, I want a public page to show outcomes only, with no request text, transcript, diff or test output, so that sharing my results never shares my code.
75. As a Visitor, I want a "Get your own Canary" button that shows the install command with a copy button, so that I can have one myself.

### Settings

76. As an Owner, I want to change the nightly budget and the run time after setup, so that I can adjust as I learn what it costs.
77. As an Owner, I want to add a second repository later, so that I'm not limited to the one I started with.

### Doors

78. As an Owner, I want to connect OpenRouter once in the Fly dashboard and have it be the Door for my Arms, Canary's own agent and Try a model, so that one connector is all the model access Canary needs.
79. As an Owner, I want my router key held by Fly like any other connector's, so that it never sits in the Cage.
80. As an Owner, I want a router Arm pinned to one upstream provider with fallbacks off, so that a change in results isn't the router quietly sending my request somewhere else.
81. As an Owner, I want a Run to fail as "ours" when the router can't serve the pinned provider, so that another provider's answer is never counted.
82. As an Owner, I want the upstream provider and model id each response reported kept with the Run, and a change in either shown, so that I can see when the route moved.
83. As an Owner, I want to connect a provider's own connector as well and have the same model through it count as a separate Arm, so that I can measure with nothing between the request and the model.
84. As a Visitor, I want every Arm shown with its Door, such as "via OpenRouter", so that I'm not misled about what was measured.
85. As an Owner, I want Try a model to offer the models my router Door reaches, so that I can try many models through one connector.

## Implementation Decisions

### Shape

- One Canary is two Sprites in the Owner's organisation: the Perch and the Cage. No hosted service, no accounts, no user table (ADR 0001).
- Bun with nothing to install: its built-in web server and SQLite. The page is hand-written HTML, CSS and SVG with no framework and no build step.
- The Perch runs two HTTP services. The page service is authenticated until the Owner makes it public. The owner service is always authenticated. Authentication is the platform's own URL login; Canary has no auth code. Making a service public can only be done from outside the Sprite, so "Make public" is a command the Owner runs, shown with a copy button (proven in ticket 03; see item 9 in spec.md).
- The Perch holds grants to exec into, restore and checkpoint Sprites labelled as a Cage. The Cage holds only the connector for the model under test: no GitHub connector, and network denied or limited to package registries.
- Version one ships the Frozen kind of Arm only, with Claude Code as the agent and two model versions as the default pair.

### Modules

Each is a deep module: a small interface over a lot of behaviour.

- **Task maker.** Given a repository, returns candidate commits with a reason each; given a chosen commit, returns a Task (start state, request with the original kept, check, target tests). Candidate rules: at least one test file and one non-test file changed, under 200 changed lines outside tests, at most 8 files, and a message or linked issue that says what was wanted.
- **Prover.** Given a Task, runs it three times in two states with no model, and returns proven or rejected with a reason.
- **Cage driver.** The only module that talks to the Cage. Its interface is: build and checkpoint, restore, start a job, read a job's result. It hides the ten-minute exec limit by starting the job in the background and polling for a result file, and holds the Cage awake while a job runs. It wakes the Cage before restoring it, and takes a command's exit status from the JSON answer (spec.md, item 2).
- **Runner.** Given a Task and an Arm, produces a Run: restore, place the start state, start the agent unattended with limits on time and turns, copy the commit's tests in, run the check, collect the outcome, the artifacts and the numbers.
- **Night planner.** Given the Tasks, the Arms and the budget, decides which Runs happen tonight, rotating Tasks to stay inside the budget so that the full set is run within a week where the budget allows it.
- **Cause reader.** Given a failed Run's artifacts, files it under exactly one cause. Environment failures ("ours") are decided from the evidence of the environment, not by a model.
- **Verdict.** A pure function from Runs and a Baseline to Singing, Quiet or Asleep, with the sentence, the flipped Tasks and the Nights-to-confirm figure. No I/O.
- **Records.** One SQLite file on the Perch, checkpointed after each Night.
- **Connectors.** One thin module over the platform's connector gateway: what is connected, what is missing with its setup link, and calls to GitHub, the model and Deepgram.
- **Page and owner services.** The two HTTP surfaces. Live progress (setup's proof, the drill, Try a model) is streamed to the page.
- **Installer.** The one script the Owner runs. Idempotent: a second run updates Canary's code and leaves the Cage's checkpoint alone.

### Rules that must hold

- Pass or fail is the test command's exit. A model never decides it.
- A Task passes only if the commit's target tests pass and every test that passed before still passes.
- The Cage is restored before every Run, including drill and Try a model Runs.
- Quiet requires both: p under 0.05 by Fisher's exact test on the last seven Nights against the Baseline, and a drop of at least 10 points. A flipped Task is flagged by name regardless.
- Runs with the cause "ours" are excluded from the rate and listed apart.
- Drill Runs are stored apart from real Runs and never enter a Baseline or a verdict.
- Canary's own agent uses one fixed model, the same every Night.
- Every Arm has a Door. The default is OpenRouter, through Fly's OpenRouter connector; a provider's own connector is a direct Door the Owner may add. A router Door is used only pinned to one upstream provider with fallbacks off; a request the router can't serve that way fails as "ours". Canary's own agent is pinned the same way. The upstream provider and model id each response reports are stored with the Run, and the Door is shown wherever the Arm is.
- For a private repository, the public page service never returns request text, transcripts, diffs or test output. This is enforced where the response is built, not hidden in the browser.
- Canary only reads the Owner's repositories. It never pushes, opens pull requests or writes to them.

### Records

| Table | Holds |
|---|---|
| repos | Repository, how to install it, how to test it, the Cage checkpoint, whether it is private |
| tasks | Commit, parent, request (original and tidied), test command, checkpoint |
| proofs | Per Task made from a commit: state, what was found, what the tests printed, and the Task's files once proven |
| arms | Agent, version, model, Door, pinned upstream if the Door is a router, the id it answers with, settings, kind, whether the Owner only tried it |
| nights | When, budget, which Runs were planned, whether it finished |
| songs | Per Night: the words it says, and the audio |
| runs | Task, Arm, Night, outcome, cause, turns, tokens, seconds, cost, model id and upstream provider reported |
| artifacts | Per Run: transcript, diff, test output |
| verdicts | Per Night and Arm: rates, the comparison, the state, why |
| setups | What the Owner started at the end of setup: repository, chosen commits, limit, how far it came, its first comparison |
| drills, drillRuns, drillArtifacts | Each drill and its Runs, apart from the real ones |
| settings | Budget, the drill's weaker model, whether Visitors may run the drill. The run time is kept by the schedule (spec.md, "The Owner's controls") |

### The page

- First screen: the canary drawn on a perch with no cage around it, the one sentence, and the "Make the model worse" button. Visitors also see "Get your own Canary".
- Below: the evidence (chart and grid as one unit), Compared, and a closing block with the Sprites table and how it's kept honest. A Run opens in a side drawer.
- Near-monochrome; canary yellow is the only accent. Muted outcome colours in the grid. One typeface. Light and dark by system setting. The first screen and the drill are designed for a phone first.
- The word "arm" does not appear on the page. Canary is described as a personal agent, never as an "eval tool".
- Setup is one screen, four steps (Connect, Repository, Tasks, Start), built from the same parts.

### Order of work

The items under "What must be proven first" in spec.md come before anything is built on them. Any one failing changes the design; the fallbacks are listed there.

## Testing Decisions

A good test here drives Canary the way an Owner or a Visitor does and checks what they would see. It does not reach into tables or call internal functions, so the modules behind the surface can be reshaped freely.

Two seams, proposed and awaiting the Owner's agreement:

1. **The Perch's two HTTP services.** Tests start a Perch with a fake Cage driver and a fake connector gateway, then make the requests a browser would. Through this one seam: setup end to end; a router Arm whose fake gateway answers from a different upstream, expecting an "ours" failure and a visible change; a Night producing Runs and a verdict; the page's states; the drill; Try a model; the outcomes-only view for a private repository; that the owner service's actions are not reachable through the page service. The fakes sit at the two outward boundaries only (the Cage driver and the platform's bridge: the connectors, the nightly schedule, whether the page is public and the Perch's own checkpoint); everything between them is real, including Records on a temporary SQLite file.
2. **The Verdict function.** Pure and table-driven: given these Runs and this Baseline, expect this state and sentence. It gets its own seam because the cases that matter (borderline p-values, the 10-point floor, a flipped Task with an unchanged rate, "ours" excluded, no Runs) are many and tedious to stage through HTTP.

Not automated: anything that needs real Sprites or real model spend. Those are the "prove first" items, done by hand once and written into spec.md, plus one install on an organisation that has never seen Canary before submitting.

The Task maker and Prover are exercised through seam 1 using a small fixture repository built inside the test, with commits made for the purpose: one good candidate, one whose tests pass without the fix, one flaky.

There is no prior art in this repository; these are its first tests. Bun's built-in test runner, with nothing to install.

## Out of Scope

- A hosted service, accounts, or any shared data between Canaries.
- Typed tasks, tasks outside code, and agents working on live apps through MCP.
- A second lane (a forked Cage so two Arms run at once).
- The Latest and Bare kinds of Arm. If Claude Code won't run through the OpenRouter connector, Codex is tried next; Bare remains the last fallback.
- The dated log repository, and push or email messages.
- Coding agents from other vendors beyond what the Owner's connectors make trivial.
- An update mechanism other than running the install again.
- Ranking models for anyone but the Owner. Public leaderboards and fixed public benchmarks.
- Measuring a subscription; version one measures API Doors (OpenRouter by default, or a provider's own connector) and says which.
- Unpinned router Arms, where the router chooses the upstream.
- A separate marketing site.
- Refusal probes and a weekly summary.

## Further Notes

- **Deadline.** Submissions close at 13:30 IST on Saturday 2 January 2027. Everything must be written during Hack-mas, in this repository, with no code from elsewhere.
- **Cut order if time runs short**: Try a model; adding a second repository; other vendors' agents; the outcomes-only view (a Canary on a private repository then simply can't be made public); live proof in setup; the Song. Never cut: proving Tasks, the restore before every Run, the statistics, the drill, the install script.
- **Our own Canary's Arms and money.** About $3 of OpenRouter credit covers the build and the demo. Our Canary watches small, cheap models only, pinned as listed in spec.md under "What our own Canary watches", on a nightly budget of $0.40.
- **Demo repositories.** A first count of the Owner's public repositories found few commits that changed code and tests together (13, 6, 5 and 4 in the best four). Ten proven Tasks may need two repositories, or one small open-source project added and named on the page.
- **Observed on 27 and 28 December.** These are not yet all written into spec.md:
  - The dashboard has an OpenRouter connector that takes an API key (seen 28 December; an earlier search of the catalogue missed it). Claude Code runs through it, pinned to one upstream, with the Cage's network denied (proven 28 December; settings in spec.md). A connector is given to Sprites by name prefix or labels. The prefix `canary-` suits OpenRouter; GitHub and Deepgram need the label `perch`, because the Cage's name starts with `canary-` too.
  - A Perch with label-based grants could exec into the Cage from inside, with no API token. It could checkpoint and restore the Cage the same way (proven 28 December; spec.md, item 2). A sleeping Cage must be woken with an exec before it is restored.
  - A checkpoint made across Sprites is named by the caller, not assigned.
  - Each named service has its own URL and is authenticated by default. Making one public is the organisation's act from outside the Sprite; nothing inside can do it.
  - A Sprite idles 30 seconds after its last connection, and its background processes are paused until something wakes it (spec.md, item 2). A Run's job must be covered by a keep-awake hold (at most an hour per call, renewable) or run as a service.
- Deepgram text-to-speech works through its connector, for a Sprite labelled `perch` (proven 28 December; spec.md, item 7).
- No connectors were connected on the account on 27 December. That is a dashboard step only the Owner can do.
