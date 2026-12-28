# Canary

A personal agent that keeps watch on the coding agent its Owner pays for, by replaying tasks from the Owner's own git history and reporting whether the results changed.

## Language

### People

**Owner**:
The one person a Canary works for: it runs on their Sprites, reads their repositories and spends their model budget.
_Avoid_: User, customer, account, admin

**Visitor**:
Anyone looking at a Canary's public page who is not its Owner.
_Avoid_: User, guest, viewer

### The thing itself

**Canary**:
One installation belonging to one Owner. There is no shared service; every Owner has their own Canary.
_Avoid_: Instance, tenant, workspace, eval tool

**Perch**:
The Sprite where a Canary itself lives.

**Cage**:
The Sprite where runs happen, always restored to its checkpoint first.
_Avoid_: Sandbox, runner

### What the canary says

**Singing**:
The canary's state when Runs exist and no change was detected.
_Avoid_: Healthy, green, nominal, OK

**Quiet**:
The canary's state when a change was detected.
_Avoid_: Alert, red, degraded, failing

**Asleep**:
The canary's state when there are no Runs yet to judge.
_Avoid_: Empty, pending, unknown

**Song**:
The spoken morning report.
_Avoid_: Summary, digest, briefing

### Measuring

**Task**:
One commit turned into a start state, a request and a check.
_Avoid_: Test case, eval, benchmark item

**Arm**:
One thing under test: a coding agent at a version, a model, the Door it is reached through, and its settings.
_Avoid_: Variant, config, model (an Arm is more than its model)

**Door**:
The way a model is reached: the provider's own API, a router, or a subscription. The same model through two Doors is two Arms.
_Avoid_: Channel, route, backend, provider (a router is a Door, not a provider)

**Run**:
One Arm attempting one Task once.
_Avoid_: Attempt, trial, job

**Night**:
All the Runs of one pass, started by the schedule or by the Owner.
_Avoid_: Batch, cycle

**Drill**:
Three quick Runs of an Arm whose model was swapped for a weaker one on purpose, to show the canary going Quiet. They are kept apart and nothing is judged by them.
_Avoid_: Simulation, demo mode, test run

**Baseline**:
The Runs a Night is compared against.
