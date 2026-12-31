/* Strumenti della versione di prova (npm run prova). Nella versione vera questo file non viene mai caricato. */

const NOTES = ["Passeggiata lunga dopo cena.", "Finito il libro che rimandavo da mesi.", "Giornata storta, ma la pizza ha aiutato.",
  "Prima nuotata dell’anno 🌊", "Pranzo dai nonni. Risate fino alle quattro.", "Pioggia, tè caldo e musica.",
  "Mattina lenta. Ho cucinato per tutti e nel pomeriggio siamo rimasti in giardino a parlare fino a quando è calato il sole."];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Un paesaggio disegnato a caso, per provare le foto senza usarne di vere. */
function randomPhoto() {
  const [w, h] = pick([[900, 600], [900, 600], [600, 800], [900, 675]]);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const [sky, glow, near] = pick([["#7FA6C9", "#F6DDB8", [46, 84, 72]], ["#E8A07E", "#F8E3BC", [92, 58, 74]], ["#A9C7CF", "#EEF1E4", [70, 104, 80]], ["#3E5478", "#D9A79B", [28, 38, 62]]]);
  const air = ctx.createLinearGradient(0, 0, 0, h * 0.75);
  air.addColorStop(0, sky);
  air.addColorStop(1, glow);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255, 248, 230, .9)";
  ctx.beginPath();
  ctx.arc(w * (0.2 + Math.random() * 0.6), h * (0.25 + Math.random() * 0.2), h * 0.06, 0, 7);
  ctx.fill();
  for (let layer = 0; layer < 4; layer++) {
    const phase = Math.random() * 9;
    ctx.fillStyle = `rgba(${near.join()}, ${0.3 + layer * 0.22})`;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) ctx.lineTo(x, h * (0.52 + layer * 0.12) + Math.sin(x / (90 + layer * 40) + phase) * h * 0.06 + Math.sin(x / 37 + phase) * h * 0.012);
    ctx.lineTo(w, h);
    ctx.fill();
  }
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
}

/** Un anno verosimile: l'umore cambia piano, qualche giorno manca, pochi sono speciali. */
function randomYear(year, until) {
  const entries = [];
  let mood = 3.4;
  for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    if (date > until) break;
    mood = Math.max(1.6, Math.min(4.7, mood + (Math.random() - 0.48) * 0.7));
    if (Math.random() < 0.07) continue;
    entries.push({
      date,
      score: Math.max(1, Math.min(5, Math.round(mood + (Math.random() - 0.5) * 1.8))),
      is_special: Math.random() < 0.035,
      note: Math.random() < 0.12 ? pick(NOTES) : "",
      photo: Math.random() < 0.08 ? randomPhoto() : undefined,
    });
  }
  return entries;
}

function button(label, onClick) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "export";
  el.textContent = label;
  el.addEventListener("click", onClick);
  return el;
}

export function setupDev({ state, api, openSheet, closeDetail, showToast, reload, todayIso }) {
  const attempt = (action) => async () => {
    try { await action(); await reload(); } catch { showToast("Operazione non riuscita"); }
  };
  const replaceYear = (entries) => api("/api/dev/year", { year: state.year, entries });

  const bar = document.createElement("div");
  bar.className = "dev-bar";
  const tag = document.createElement("span");
  tag.textContent = "Prova";
  bar.append(
    tag,
    button("Riempi l’anno", attempt(() => {
      const today = todayIso();
      // L'anno in corso si ferma a oggi, gli altri sono completi.
      return replaceYear(randomYear(state.year, today.startsWith(`${state.year}-`) ? today : `${state.year}-12-31`));
    })),
    button("Svuota l’anno", attempt(() => replaceYear([]))),
  );
  document.querySelector(".foot").append(bar);
  document.getElementById("logout").hidden = true;

  let current = null;
  const actions = document.createElement("div");
  actions.className = "dev-actions";
  actions.append(
    button("Modifica", () => { closeDetail(); openSheet(current, state.entries[current]); }),
    button("Elimina", () => { closeDetail(); attempt(() => api("/api/dev/delete", { date: current }))(); }),
  );
  document.getElementById("detail").append(actions);

  return {
    showActions(dateKey) {
      current = dateKey;
      actions.hidden = !state.entries[dateKey];
    },
  };
}
