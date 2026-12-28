/** Text that is safe to put into a page as it is. */
export class Html {
  constructor(readonly text: string) {}
}

export type Piece = string | number | Html | Piece[] | null | false;

/** Everything put into a template is escaped, unless it came from this function itself. */
export function html(strings: TemplateStringsArray, ...pieces: Piece[]): Html {
  return new Html(strings.reduce((page, text, i) => page + render(pieces[i - 1] ?? null) + text));
}

function render(piece: Piece): string {
  if (piece === null || piece === false) return "";
  if (piece instanceof Html) return piece.text;
  if (Array.isArray(piece)) return piece.map(render).join("");
  return Bun.escapeHTML(String(piece));
}
