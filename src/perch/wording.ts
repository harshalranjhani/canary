/** Words that name no particular thing, so a message made only of them asks for nothing. */
const EMPTY = new Set(
  `a an and are as at be but by for from in into is it its of on or our so some that the them this to up was we with
  again all also more most new now old other few several various
  add added adding adds change changed changes changing correct corrected delete deleted edit edits fix fixed fixes fixing
  improve improved improvements improves make makes merge merged modify modified remove removed removes revert reverts
  reverted tweak tweaks update updated updates updating use
  address addressed apply applied bug bugfix bugfixes bugs bump checkpoint chore ci clean cleaning cleanup code comment comments
  commit commits docs done draft error errors failing feat feature feedback file files final format formatting hotfix initial
  issue issues last latest lint linting linter minor misc nit nits part patch perf pr progress readme refactor refactored
  refactoring release review reviews save small snapshot stuff style suggestion suggestions temp test tested testing tests
  thing things tidy tmp try typo typos version wip work working works`.split(/\s+/),
);
const words = new Intl.Segmenter("en", { granularity: "word" });

/** Leaves out what tools add to a message and nobody asked for. Each has to look exactly like it, since what is left is what the agent is asked. */
export function withoutBoilerplate(text: string, instead: string) {
  return text
    .replace(/^[ \t]*<!--[^]*?-->/gm, instead) // notes in a template
    .replace(/^(signed-off|co-authored|co-developed|reviewed|acked|tested|reported|suggested|helped|approved)-by: .*$/gim, instead)
    .replace(/^change-id: I[0-9a-f]+$/gim, instead)
    .replace(/^\W*generated (with|by) \[.*$/gim, instead)
    .replace(/^\(cherry picked from commit \w+\)$/gm, instead)
    .replace(/^Merge (pull request|branch|remote-tracking branch|tag) .*$/gm, instead);
}

/** How many words of a text say something about what was wanted. */
export function tellingWords(text: string) {
  const plain = withoutBoilerplate(text, " ")
    .replace(/^#\s.*$/gm, " ") // git's list of conflicts
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[\w./-]*#\d+/g, " ")
    .replace(/(?!\b[A-Z][a-z]+\.js\b)(?<!\S)\S*\w\.[a-z]\w{0,4}\b/g, " ") // file names, but not Node.js
    .replace(/\b[0-9a-f]{7,40}\b/g, " "); // commits
  let telling = 0;
  for (const { segment, isWordLike } of words.segment(plain))
    if (isWordLike && /\p{L}{2}|\p{Lo}/u.test(segment) && !EMPTY.has(segment.toLowerCase())) telling++;
  return telling;
}

/** One telling word is a topic ("fix login"); it takes two to say what was wanted of it. */
export function saysWhatWasWanted(text: string) {
  return tellingWords(text) >= 2;
}
