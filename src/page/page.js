// Everything works without this script; it opens Runs in the drawer and keeps the page current.
const drawer = document.getElementById("drawer");
const opened = document.getElementById("opened");

async function load(href) {
  const response = await fetch(href);
  if (!response.ok) throw new Error(`${href} answered ${response.status}`);
  return new DOMParser().parseFromString(await response.text(), "text/html");
}

document.addEventListener("click", async (event) => {
  const square = event.target.closest?.("a.run");
  if (!square || !drawer || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  try {
    opened.replaceChildren((await load(square.href)).querySelector("article"));
    if (!drawer.open) drawer.showModal();
    drawer.scrollTop = 0;
  } catch {
    location.href = square.href;
  }
});

// A click on the dialog itself, and not on anything in it, is a click outside the drawer.
drawer?.addEventListener("click", (event) => {
  if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
});

const nights = () => [...document.querySelectorAll(".nights")];

/** The latest Night is on the right, so that is where each grid starts. */
for (const grid of nights()) grid.scrollLeft = grid.scrollWidth;

async function refresh() {
  if (!document.querySelector("#evidence .nights :is(.running, .waiting), #tasks .proving, #repositories .building")) return;
  try {
    // An open drawer gives the focus back to its square when it closes, so the square has to stay.
    if (!drawer.open) await replaceSections();
  } catch {
    // The Perch can be out of reach for a moment; the next refresh asks again.
  }
  setTimeout(refresh, 2000);
}

async function replaceSections() {
  const now = await load("/");
  if (drawer.open) return;
  const held = nameOf(document.activeElement);
  const troubleOpen = document.querySelector("#evidence details")?.open;
  const scrolled = nights().map((grid) => (grid.scrollLeft + grid.clientWidth >= grid.scrollWidth - 1 ? null : grid.scrollLeft));
  for (const id of ["first", "evidence", "compared", "tasks", "repositories"]) {
    const [before, after] = [document.getElementById(id), now.getElementById(id)];
    // Left alone when nothing has changed, so that the song doesn't start over.
    if (before && after && before.innerHTML !== after.innerHTML) before.replaceWith(after);
  }
  const trouble = document.querySelector("#evidence details");
  if (trouble && troubleOpen !== undefined) trouble.open = troubleOpen;
  // A grid that was at its latest Night stays there when another one is added.
  nights().forEach((grid, i) => (grid.scrollLeft = scrolled[i] ?? grid.scrollWidth));
  if (held && !document.activeElement?.matches("a, button"))
    [...document.querySelectorAll("#evidence :is(a, button)")].find((thing) => nameOf(thing) === held)?.focus({ preventScroll: true });
}

/** What a square or a button is for, which stays the same when the page around it is replaced. */
function nameOf(thing) {
  if (!thing?.closest("#evidence")) return null;
  return thing.href ?? (thing.form ? new URLSearchParams(new FormData(thing.form)).toString() : null);
}
setTimeout(refresh, 2000);
