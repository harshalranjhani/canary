import { describe, type Arm } from "./arms.ts";
import type { Night, Run } from "./records.ts";
import { day, tally, type Verdict } from "./verdict.ts";

/** Deepgram's voice for the canary. */
const VOICE = "aura-2-thalia-en";
/** The longest to wait for it. Twenty seconds of speech took 7 (spec.md, item 7). */
export const SONG_SECONDS = 60;

type Sung = {
  verdict: Pick<Verdict, "sentence">;
  night: Pick<Night, "date" | "state">;
  /** Every Run so far. */
  runs: Run[];
  arms: Arm[];
};

/** What the canary sings after a Night: the page's own sentence, then the figures of the Night's column. */
export function wordsOf({ verdict: { sentence }, night, runs, arms }: Sung) {
  const spoken = arms.reduce((text, arm) => text.replaceAll(describe(arm), nameOf(arm).join(" ")), sentence);
  const ended = runs.filter((run) => run.date === night.date && run.outcome && arms.some(({ id }) => id === run.arm));
  const counted = ended.filter((run) => run.cause !== "ours");
  const notCounted = ended.length - counted.length;
  return [
    `${spoken}.`,
    `On the night of ${day(night.date)}, ${figures(counted, arms, spoken !== sentence)}.`,
    notCounted > 0 && `${notCounted} ${notCounted === 1 ? "run was" : "runs were"} not counted.`,
    night.state === "incomplete" && "The night was not complete.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** How each Arm did. What their names share is said once, with the first, or not at all if the sentence has said it. */
function figures(counted: Run[], arms: Arm[], named: boolean) {
  if (counted.length === 0) return "no run was counted";
  const each = arms
    .map((arm) => ({ name: nameOf(arm), ...tally(counted.filter((run) => run.arm === arm.id)) }))
    .filter(({ runs }) => runs > 0);
  const { passed, runs } = each[0]!;
  const ofRuns = `${passed} of ${runs} ${runs === 1 ? "run" : "runs"}`;
  if (arms.length === 1) return `${ofRuns} passed`;
  const short = (name: string[]) => name.filter((part) => !each.every((other) => other.name.includes(part)));
  const first = named && each.length > 1 ? short(each[0]!.name) : each[0]!.name;
  const others = each.slice(1).map(({ name, passed, runs }) => `${short(name).join(" ")} passed ${passed} of ${runs}`);
  const told = [`${first.join(" ")} passed ${ofRuns}`, ...others];
  return told.length === 1 ? told[0]! : `${told.slice(0, -1).join(", ")}, and ${told.at(-1)}`;
}

/** What tells a watched Arm apart, in parts that are read out well: "v4.1" comes out as "v forty point one". */
function nameOf({ model, door, upstream }: Arm) {
  const words = model.split("/").at(-1)!.replace(/\bv(?=\d)/g, "").split("-");
  return upstream ? [...words, `via ${door}`, `from ${upstream.name}`] : [...words, `direct from ${door}`];
}

/** Has Deepgram say the words, and gives the audio as MP3. */
export async function sing(baseUrl: string, words: string, signal: AbortSignal) {
  const response = await fetch(`${baseUrl}/v1/speak?model=${VOICE}&encoding=mp3`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: words }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(SONG_SECONDS * 1000)]),
  });
  if (!response.ok) throw new Error(`Deepgram answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return response.bytes();
}
