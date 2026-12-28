# 19: The Song

**What to build:** Pressing the canary plays the morning report, spoken, about twenty seconds long. Without Deepgram connected the canary is simply silent.

**Blocked by:** 01 (Connect the connectors), 12 (The verdict)

**Status:** done

The Owner connected Deepgram on 28 December. This ticket's proof was the first use from a Sprite.

Done on 28 December 2026. The proof is under item 7 in spec.md, and how the Song works is under "It reports". Notes for later tickets:

- "The latest Song" is offered only while the page would still say the same words. Once another Night's Runs change them, the canary is silent until that Night's Song is made. A Night cut off by a restart has none.
- The Song is made before the Night is marked as over, which takes about 7 seconds and at most 80. A restart in that time files the Night as incomplete, although its Runs were made.
- A Quiet Song that names several agents and Tasks runs well past twenty seconds.
- The Song can name Tasks, as the sentence does. If ticket 18 hides Task titles from Visitors, the Song needs the same.
- Drill Runs (ticket 17) must be left out of the Song's figures, as of the page's.
- The play and stop script in page.js was tried in Chrome with a real Song. It has no automated test, and it hasn't been tried in Safari.

- [x] Text-to-speech through the Deepgram connector is shown working, and spec.md's item 7 is marked proven or failed
- [x] After each Night a Song is made from the verdict's sentence and the main figures, and kept
- [x] Pressing the canary plays the latest Song; sound never plays on its own
- [x] With no Deepgram connector, nothing breaks and the canary gives no sign of a missing Song to Visitors
- [x] The Song says the same thing the page says
