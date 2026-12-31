/* Strumenti della versione di prova (npm run prova). Nella versione vera questo file non viene mai caricato. */

const NOTES = ["Passeggiata lunga dopo cena.", "Finito il libro che rimandavo da mesi.", "Giornata storta, ma la pizza ha aiutato.",
  "Prima nuotata dell’anno 🌊", "Pranzo dai nonni. Risate fino alle quattro.", "Pioggia, tè caldo e musica.",
  "Mattina lenta. Ho cucinato per tutti e nel pomeriggio siamo rimasti in giardino a parlare fino a quando è calato il sole."];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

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
