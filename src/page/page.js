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

let song = null;

// A press on the canary plays its Song, and another press stops it.
document.addEventListener("click", (event) => {
  const singer = event.target.closest?.("a.singer");
  if (!singer || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  if (song && !song.paused) return song.pause();
  song = new Audio(singer.href);
  // If it can't be played, or is stopped before it begins, the canary is silent.
  song.play().catch(() => {});
});

// Copying needs this script, so the button only shows with it.
for (const button of document.querySelectorAll("[data-copy]")) {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const command = button.parentElement.querySelector("code");
    try {
      await navigator.clipboard.writeText(command.textContent);
      button.textContent = "Copied";
      setTimeout(() => (button.textContent = "Copy"), 2000);
    } catch {
      // The browser wouldn't, so the command is selected for the Visitor to copy.
      getSelection().selectAllChildren(command);
    }
  });
}

const nights = () => [...document.querySelectorAll(".nights")];

/** The latest Night is on the right, so that is where each grid starts. */
for (const grid of nights()) grid.scrollLeft = grid.scrollWidth;

async function refresh() {
  if (!document.querySelector("#evidence .nights :is(.running, .waiting), #last-night.under-way, #tasks .proving, #repositories .building, .live")) return;
  try {
    // An open drawer gives the focus back to its square when it closes, so the square has to stay.
    if (!drawer?.open) await replaceSections();
  } catch {
    // The Perch can be out of reach for a moment; the next refresh asks again.
  }
  setTimeout(refresh, 2000);
}

async function replaceSections() {
  const now = await load(location.href);
  if (drawer?.open) return;
  const held = nameOf(document.activeElement);
  const troubleOpen = document.querySelector("#evidence details")?.open;
  const scrolled = nights().map((grid) => (grid.scrollLeft + grid.clientWidth >= grid.scrollWidth - 1 ? null : grid.scrollLeft));
  for (const id of ["first", "evidence", "compared", "tasks", "repositories", "connect", "candidates", "start"]) {
    const [before, after] = [document.getElementById(id), now.getElementById(id)];
    // Left alone when nothing has changed, so that the song doesn't start over.
    if (before && after && before.innerHTML !== after.innerHTML) before.replaceWith(after);
  }
  // With no Song to press there would be no way to stop one, and it no longer says what the page says.
  if (!document.querySelector("a.singer")) song?.pause();
  const trouble = document.querySelector("#evidence details");
  if (trouble && troubleOpen !== undefined) trouble.open = troubleOpen;
  // A grid that was at its latest Night stays there when another one is added.
  nights().forEach((grid, i) => (grid.scrollLeft = scrolled[i] ?? grid.scrollWidth));
  if (held && !document.activeElement?.matches("a"))
    [...document.querySelectorAll(":is(#first, #evidence) a")].find((thing) => nameOf(thing) === held)?.focus({ preventScroll: true });
}

/** What a square or the canary opens, which stays the same when the page around it is replaced. */
function nameOf(thing) {
  return thing?.closest("#first, #evidence") ? (thing.href ?? null) : null;
}
setTimeout(refresh, 2000);
