# Canary in 62 seconds

[**Download the narrated video with captions**](https://raw.githubusercontent.com/harshalranjhani/canary/main/docs/demo/canary.mp4) · MP4 · 1280 × 720 · 4 MB

Canary replays fixes from your GitHub history to answer one question. **Is your coding agent getting worse at your work?**

## Replay a real drill

[**Download the interactive replay**](https://raw.githubusercontent.com/harshalranjhani/canary/main/src/page/demo.html) and open the HTML file in a browser. Press **Make the model worse**, then open each Run to see its diff and test output. No login, installation or model credit is needed.

![Recorded drill on Fly Sprites showing DeepSeek passing and Mistral Nemo giving up three times](recording.gif)

On 30 December, DeepSeek V4.1 Flash passed all seven tests for [Durations with days](../../tasks/durations-with-days). Mistral Nemo left the code unchanged on all three attempts in this drill. Two earlier drills encountered provider errors. This accelerated replay shows the completed drill.

## Video walkthrough

The narrated video uses sample data. The weaker model misses three Tasks that the regular model usually solves. The bird goes Quiet for the drill, and the nightly record stays intact.

| Time | What to watch for |
| --- | --- |
| 0:05 | Pick a commit that changed code and tests together. |
| 0:11 | Check that the tests distinguish the fix from the original bug. |
| 0:18 | See how two Fly Sprites give every attempt the same starting point. |
| 0:25 | Find the drop in the chart, then open a square to inspect the diff and tests. |
| 0:40 | Press **Make the model worse** to try the drill. |

[Inspect the evidence](evidence.png) · [Open a sample Run](run.png) · [Install your own Canary](../../README.md#install-canary)
