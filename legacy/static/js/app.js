/* ——————————————————————————————
   DAYMARK
   —————————————————————————————— */

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const grid = $("grid");
  const monthsEl = $("months");
  const yearLabel = $("year-label");
  const prevBtn = $("prev-year");
  const nextBtn = $("next-year");
  const cta = $("cta");
  const exportLink = $("export");
  const toast = $("toast");

  const detail = $("detail");
  const detailScrim = $("detail-scrim");
  const sheet = $("sheet");
  const sheetScrim = $("sheet-scrim");

  const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
  const TODAY_ISO = isoDate(TODAY);
  const CURRENT_YEAR = TODAY.getFullYear();

  const state = { year: CURRENT_YEAR, entries: {}, openDetailDate: null };

  const fmtLong = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const fmtShort = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" });

  const SCORE_COLORS = { 1: "#C95D57", 2: "#E9A29A", 3: "#E9E7E1", 4: "#A7C9A6", 5: "#387A50" };

  function isoDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /* ——— Caricamento anno ——— */

  async function loadYear(year) {
    state.year = year;
    yearLabel.textContent = year;
    prevBtn.disabled = false;
    nextBtn.disabled = year >= CURRENT_YEAR;
    exportLink.href = `/export/${year}`;
    document.title = `DAYMARK — ${year}`;

    const res = await fetch(`/api/year/${year}`);
    const data = await res.json();
    state.entries = data.entries || {};
    renderGrid();
    updateCta();
  }

  /* ——— Griglia annuale ——— */

  function step() {
    const cs = getComputedStyle(document.documentElement);
    const cell = parseFloat(cs.getPropertyValue("--cell")) || 12;
    const gap = parseFloat(cs.getPropertyValue("--gap")) || 4;
    return cell + gap;
  }

  function renderGrid() {
    const year = state.year;
    const start = new Date(year, 0, 1);
    const offset = (start.getDay() + 6) % 7; // lunedì = 0
    const total = Math.round((new Date(year + 1, 0, 1) - start) / 86400000);
    const weeks = Math.ceil((offset + total) / 7);
    const s = step();

    const frag = document.createDocumentFragment();
    const monthLabels = [];
    let lastMonth = -1;
    let lastLabelCol = -99;

    for (let col = 0; col < weeks; col++) {
      let firstDayOfMonth = -1;
      for (let row = 0; row < 7; row++) {
        const cellEl = document.createElement("button");
        cellEl.className = "cell";
        cellEl.type = "button";

        const idx = col * 7 + row - offset;
        if (idx < 0 || idx >= total) {
          cellEl.classList.add("empty");
          cellEl.tabIndex = -1;
          cellEl.disabled = true;
          cellEl.setAttribute("aria-hidden", "true");
        } else {
          const d = new Date(year, 0, 1 + idx);
          const key = isoDate(d);
          const e = state.entries[key];

          if (d.getDate() === 1 && firstDayOfMonth === -1) firstDayOfMonth = d.getMonth();

          cellEl.dataset.date = key;
          cellEl.style.setProperty("--d", `${col * 13 + row * 6}ms`);

          if (e) {
            if (e.is_special) cellEl.classList.add("special");
            else if (e.score) cellEl.dataset.score = e.score;
            if (e.note) cellEl.classList.add("has-note");
          }
          if (key === TODAY_ISO && year === CURRENT_YEAR) cellEl.classList.add("today");

          const label = fmtLong.format(d);
          cellEl.setAttribute("aria-label",
            e ? `${label} — ${e.is_special ? "giorno speciale" : `valutazione ${e.score} su 5`}`
              : `${label} — non registrato`);

          cellEl.addEventListener("click", () => openDetail(key, cellEl));
        }
        frag.appendChild(cellEl);
      }
      if (firstDayOfMonth !== -1 && firstDayOfMonth !== lastMonth && col - lastLabelCol >= 2) {
        monthLabels.push({ col, month: firstDayOfMonth });
        lastMonth = firstDayOfMonth;
        lastLabelCol = col;
      }
    }

    grid.replaceChildren(frag);

    const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
    const mFrag = document.createDocumentFragment();
    for (const m of monthLabels) {
      const span = document.createElement("span");
      span.textContent = MONTHS[m.month];
      span.style.left = `${m.col * s}px`;
      mFrag.appendChild(span);
    }
    monthsEl.replaceChildren(mFrag);

    const scroll = $("grid-scroll");
    if (window.innerWidth > 640) scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
  }

  function cellFor(dateKey) {
    return grid.querySelector(`.cell[data-date="${dateKey}"]`);
  }

  /* ——— Overlay: mostra / nascondi ——— */

  function show(el) {
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
  }

  function hide(el, after) {
    el.classList.remove("show");
    setTimeout(() => { el.hidden = true; if (after) after(); }, 380);
  }

  /* ——— Dettaglio giornata ——— */

  function openDetail(dateKey, cellEl) {
    const e = state.entries[dateKey];
    const d = new Date(`${dateKey}T00:00:00`);

    $("detail-date").textContent = fmtLong.format(d);

    const ratingEl = $("detail-rating");
    ratingEl.replaceChildren();
    if (e && e.score) {
      const dot = document.createElement("i");
      dot.style.background = SCORE_COLORS[e.score];
      if (e.score === 3) dot.style.boxShadow = "inset 0 0 0 1px rgba(29,29,31,.08)";
      const n = document.createElement("span");
      n.className = "n";
      n.textContent = `${e.score} / 5`;
      ratingEl.append(dot, n);
    } else {
      ratingEl.hidden = true;
    }
    if (e && e.score) ratingEl.hidden = false;

    $("detail-special").hidden = !(e && e.is_special);

    const noteEl = $("detail-note");
    noteEl.textContent = (e && e.note) ? e.note : "";
    noteEl.hidden = !(e && e.note);

    state.openDetailDate = dateKey;
    show(detailScrim);
    show(detail);

    // Posizionamento desktop: vicino alla casella, sempre dentro il viewport
    if (window.innerWidth > 640 && cellEl) {
      requestAnimationFrame(() => {
        const r = cellEl.getBoundingClientRect();
        const card = detail.getBoundingClientRect();
        let left = r.left + r.width / 2 - card.width / 2;
        left = Math.max(16, Math.min(left, window.innerWidth - card.width - 16));
        let top = r.bottom + 12;
        if (top + card.height > window.innerHeight - 16) top = r.top - card.height - 12;
        top = Math.max(16, top);
        detail.style.left = `${left}px`;
        detail.style.top = `${top}px`;
      });
    } else {
      detail.style.left = "";
      detail.style.top = "";
    }
  }

  function closeDetail() {
    if (detail.hidden) return;
    state.openDetailDate = null;
    hide(detailScrim);
    hide(detail);
  }

  detailScrim.addEventListener("click", closeDetail);
  $("detail-close").addEventListener("click", closeDetail);

  /* ——— Sheet di registrazione ——— */

  let selectedScore = null;
  let specialOn = false;

  function updateSaveState() {
    $("save").disabled = selectedScore === null && !specialOn;
  }

  function openSheet() {
    selectedScore = null;
    specialOn = false;
    $("note-input").value = "";
    $("sheet-title").textContent = fmtLong.format(TODAY);
    document.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-checked", "false"));
    $("special-switch").setAttribute("aria-checked", "false");
    updateSaveState();
    show(sheetScrim);
    show(sheet);
  }

  function closeSheet() {
    if (sheet.hidden) return;
    hide(sheetScrim);
    hide(sheet);
  }

  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      const was = btn.getAttribute("aria-checked") === "true";
      document.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-checked", "false"));
      if (!was) {
        btn.setAttribute("aria-checked", "true");
        selectedScore = Number(btn.dataset.score);
      } else {
        selectedScore = null;
      }
      updateSaveState();
    });
  });

  $("special-switch").addEventListener("click", () => {
    specialOn = !specialOn;
    $("special-switch").setAttribute("aria-checked", String(specialOn));
    updateSaveState();
  });

  sheetScrim.addEventListener("click", closeSheet);

  $("save").addEventListener("click", async () => {
    const body = {
      date: TODAY_ISO,
      score: selectedScore,
      is_special: specialOn,
      note: $("note-input").value.trim(),
    };
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) { showToast(data.error || "Registrazione non riuscita"); return; }

      state.entries[data.date] = data;
      closeSheet();

      if (state.year !== CURRENT_YEAR) {
        await loadYear(CURRENT_YEAR);
      } else {
        paintCell(data.date, data);
        updateCta();
      }
      showToast("Registrato");
      const cell = cellFor(data.date);
      if (cell) {
        cell.classList.add("just-saved");
        cell.addEventListener("animationend", () => cell.classList.remove("just-saved"), { once: true });
      }
    } catch {
      showToast("Registrazione non riuscita");
    }
  });

  function paintCell(dateKey, e) {
    const cell = cellFor(dateKey);
    if (!cell) return;
    cell.className = "cell";
    delete cell.dataset.score;
    if (e.is_special) cell.classList.add("special");
    else if (e.score) cell.dataset.score = e.score;
    if (e.note) cell.classList.add("has-note");
    if (dateKey === TODAY_ISO) cell.classList.add("today");
  }

  /* ——— CTA ——— */

  function updateCta() {
    const recorded = Boolean(state.entries[TODAY_ISO]);
    cta.classList.toggle("done", recorded && state.year === CURRENT_YEAR);
    cta.querySelector(".cta-label").textContent =
      recorded && state.year === CURRENT_YEAR ? "Oggi è registrato" : "Registra oggi";
  }

  cta.addEventListener("click", () => {
    const recorded = Boolean(state.entries[TODAY_ISO]);
    if (!recorded) { openSheet(); return; }
    // Giornata già registrata: apri il dettaglio
    if (state.year !== CURRENT_YEAR) {
      loadYear(CURRENT_YEAR).then(() => {
        const cell = cellFor(TODAY_ISO);
        if (cell) openDetail(TODAY_ISO, cell);
      });
    } else {
      openDetail(TODAY_ISO, cellFor(TODAY_ISO));
    }
  });

  /* ——— Navigazione anno ——— */

  prevBtn.addEventListener("click", () => loadYear(state.year - 1));
  nextBtn.addEventListener("click", () => loadYear(state.year + 1));

  /* ——— Toast ——— */

  let toastTimer;
  function showToast(msg) {
    toast.textContent = msg;
    show(toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hide(toast), 2400);
  }

  /* ——— Tastiera ——— */

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!sheet.hidden) closeSheet();
    else if (!detail.hidden) closeDetail();
  });

  /* ——— Avvio ——— */

  loadYear(CURRENT_YEAR);
})();
