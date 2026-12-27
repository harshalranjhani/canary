---
status: accepted
---

# Each Owner installs their own Canary; there is no hosted service

Canary is offered as a product anyone can use, but every Owner installs it onto their own Sprites, in their own Fly organisation, with their own connectors and model bill. We run no shared service: our public site is simply our own Canary, made public. We chose this because a hosted service can't work on Sprites as they are (the free plan allows 3 Sprites in total, and a GitHub connector is one identity, so ours can't read a stranger's private repositories), and because the contest asks for a personal agent.

## Considered Options

- **Hosted, everyone signs in to our site.** Rejected: our Sprite limit, our model bill, and no way to read other people's private repositories.
- **Hosted front, Sprites created in the Owner's organisation with a Fly token they give us.** Rejected: we would hold strangers' Fly tokens, and they would still have to connect GitHub and a model in their own dashboard.

## Consequences

- There are no accounts, no user table and no auth code. The Owner's controls are a private service on the Perch behind Fly's own login; the page is a separate service that the Owner may make public.
- Every Owner has a dashboard step (connecting GitHub and a model) that we can detect and link to but not do for them.
- An installed Canary is on its own: there is no central place to push an update or see who is running one.
