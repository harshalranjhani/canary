# 19: The Song

**What to build:** Pressing the canary plays the morning report, spoken, about twenty seconds long. Without Deepgram connected the canary is simply silent.

**Blocked by:** 01 (Connect the connectors), 12 (The verdict)

**Status:** ready-for-agent

The Owner connected Deepgram on 28 December. It has not been checked from a Sprite; this ticket's proof is the first use.

- [ ] Text-to-speech through the Deepgram connector is shown working, and spec.md's item 7 is marked proven or failed
- [ ] After each Night a Song is made from the verdict's sentence and the main figures, and kept
- [ ] Pressing the canary plays the latest Song; sound never plays on its own
- [ ] With no Deepgram connector, nothing breaks and the canary gives no sign of a missing Song to Visitors
- [ ] The Song says the same thing the page says
