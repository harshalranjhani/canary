// Everything works without this script; it opens Runs in the drawer and keeps the squares, the proofs and the builds current.
const drawer = document.getElementById("drawer");
const opened = document.getElementById("opened");

const load = async (href) => new DOMParser().parseFromString(await (await fetch(href)).text(), "text/html");

document.addEventListener("click", async (event) => {
  const square = event.target.closest?.("a.run");
  if (!square || !drawer || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  try {
    opened.replaceChildren((await load(square.href)).querySelector("article"));
    drawer.showModal();
    drawer.scrollTop = 0;
  } catch {
    location.href = square.href;
  }
});

async function refresh() {
  if (!document.querySelector("#evidence .running, #tasks .proving, #repositories .building")) return;
  try {
    const now = await load("/");
    for (const id of ["evidence", "tasks", "repositories"]) {
      const section = now.getElementById(id);
      if (section) document.getElementById(id).replaceWith(section);
    }
  } catch {
    // The Perch can be out of reach for a moment; the next refresh asks again.
  }
  setTimeout(refresh, 2000);
}
setTimeout(refresh, 2000);
