/* L'onda sulla griglia: le caselle vicine al puntatore crescono e si scostano, come una lente morbida. */

const RADIUS = 2.1; // in caselle
const GROWTH = 0.15; // la casella sotto il puntatore arriva a 1,15 volte
const PUSH = 0.05; // spostamento massimo delle vicine, in caselle

/** Effetto a una certa distanza (in caselle): 1 al centro, 0 al bordo, senza scatti. */
export function lens(distance) {
  if (distance >= RADIUS) return { scale: 1, push: 0 };
  const angle = (Math.PI * distance) / RADIUS;
  return { scale: 1 + (GROWTH * (Math.cos(angle) + 1)) / 2, push: PUSH * Math.sin(angle) };
}

/** container è l'elemento posizionato rispetto a cui si misurano le caselle. */
export function setupWave(grid, container) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let cells = [];
  let pitch = 0;
  let moved = new Set();
  let frame = 0;
  let pointer = null;

  // offsetLeft e offsetTop ignorano l'onda in corso: le misure restano quelle a riposo.
  function measure() {
    cells = [...grid.querySelectorAll(".cell")].map((el) => ({
      el, x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2,
    }));
    pitch = (cells[0]?.el.offsetWidth ?? 0) / 0.82;
  }

  function paint() {
    frame = 0;
    const next = new Set();
    if (pointer && pitch) {
      const box = container.getBoundingClientRect();
      const px = pointer.x - box.left;
      const py = pointer.y - box.top;
      for (const { el, x, y } of cells) {
        const dx = x - px;
        const dy = y - py;
        const distance = Math.hypot(dx, dy);
        if (distance >= RADIUS * pitch) continue;
        const { scale, push } = lens(distance / pitch);
        const shift = distance ? (push * pitch) / distance : 0;
        el.style.setProperty("--follow", ".09s");
        el.style.setProperty("--grow", scale.toFixed(3));
        el.style.setProperty("--dx", `${(dx * shift).toFixed(2)}px`);
        el.style.setProperty("--dy", `${(dy * shift).toFixed(2)}px`);
        next.add(el);
      }
    }
    for (const el of moved) {
      if (next.has(el)) continue;
      for (const name of ["--follow", "--grow", "--dx", "--dy"]) el.style.removeProperty(name);
    }
    moved = next;
  }

  function follow(event) {
    if (still.matches) return;
    if (!pointer || !cells[0]?.el.isConnected) measure();
    pointer = { x: event.clientX, y: event.clientY };
    frame ||= requestAnimationFrame(paint);
  }

  function rest() {
    pointer = null;
    frame ||= requestAnimationFrame(paint);
  }

  // Con il mouse l'onda segue il movimento; con il dito risponde al tocco e non disturba lo scorrimento.
  grid.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") follow(e); });
  grid.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") follow(e); });
  for (const name of ["pointerleave", "pointerup", "pointercancel"]) {
    grid.addEventListener(name, (e) => { if (name !== "pointerup" || e.pointerType === "touch") rest(); });
  }
  window.addEventListener("resize", () => { cells = []; rest(); });
}
