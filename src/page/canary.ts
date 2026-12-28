import type { Verdict } from "../perch/verdict.ts";
import { html, type Html } from "./html.ts";

type State = Verdict["state"];

/** The canary on its perch. It is all one drawing; how it holds its head and beak says its state. */
export function canary(state: State): Html {
  return html`<svg class="canary" viewBox="0 0 320 290" role="img" aria-label="The canary is ${state}">
<path class="feather" d="M98 176 40 272l25 8 62-68z"/>
<path class="shade" d="M104 182 52 275l13 5 56-72z"/>
<path class="ink" d="M150 218v26M174 220v24"/>
${BODY[state]}
<path class="branch" d="M22 250c70-7 190-6 276 1"/>
<path class="ink" d="M141 251c2-10 8-10 9 0 2-10 9-10 11 0M165 251c2-10 8-10 9 0 2-10 9-10 11 0"/>
</svg>`;
}

const wing = html`<path class="shade" d="M116 128c-18 22-28 58-34 96 40-8 74-32 84-66 4-22-28-46-50-30z"/>
<path class="barb" d="M92 208c26-8 46-22 56-40M99 188c20-7 35-18 42-32"/>`;
const upright = html`<path class="feather" d="M150 72c-32 20-56 58-60 96-4 38 22 62 62 62 44 0 74-32 74-76 0-42-34-92-76-82z"/>`;
const eye = html`<circle class="eye" cx="196" cy="84" r="5"/>`;
const head = html`<circle class="feather" cx="182" cy="90" r="40"/>`;
const shutBeak = html`<path class="beak" d="M218 78c12 1 21 6 28 14-9 5-18 8-29 8z"/><path class="barb" d="M219 90l26 2"/>`;

const BODY: Record<State, Html> = {
  Singing: html`${upright}<g transform="rotate(-20 176 104)">${head}
<path class="beak" d="M216 76c13-4 23-3 32 1-8 7-18 12-30 13z"/><path class="beak" d="M218 93c11 2 19 7 24 15-11 1-20-1-28-6z"/>${eye}</g>${wing}
<path class="song" d="M262 34c8 9 10 21 6 33"/><path class="song" d="M279 22c13 15 16 36 9 55"/><path class="song" d="M296 10c18 21 22 51 12 77"/>`,
  Quiet: html`${upright}<g transform="translate(6 12) rotate(16 176 104)">${head}${shutBeak}${eye}</g>${wing}`,
  Asleep: html`<path class="feather" d="M136 100c-36 14-56 48-54 82 2 34 32 50 74 50 46 0 78-24 78-66 0-46-50-84-98-66z"/>
<g transform="translate(0 38) rotate(30 176 104)">${head}${shutBeak}<path class="lid" d="M188 84c4 5 11 5 15 0"/></g>${wing}`,
};
