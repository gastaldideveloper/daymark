/* ——————————————————————————————
   DAYMARK
   —————————————————————————————— */

import { api, UnauthorizedError } from "./api.js";
import { yearFigures, yearStats } from "./stats.js";
import { setupWave } from "./wave.js";
import { formatDate, formatNumber, isRtl, language, monthLabel, setupLanguage, t } from "./i18n.js";

(() => {
  const $ = (id) => document.getElementById(id);

  const grid = $("grid");
  const monthsEl = $("months");
  const yearLabel = $("year-label");
  const prevBtn = $("prev-year");
  const nextBtn = $("next-year");
  const cta = $("cta");
  const exportBtn = $("export");
  const toast = $("toast");

  const detail = $("detail");
  const detailScrim = $("detail-scrim");
  const sheet = $("sheet");
  const sheetScrim = $("sheet-scrim");

  let TODAY, TODAY_ISO, CURRENT_YEAR;
  readToday();

  const state = { year: CURRENT_YEAR, entries: {}, openDetailDate: null };

  const longDate = (d) => formatDate(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  /** Aggiorna "oggi". Restituisce true se nel frattempo il giorno è cambiato. */
  function readToday() {
    const before = TODAY_ISO;
    TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
    TODAY_ISO = isoDate(TODAY);
    CURRENT_YEAR = TODAY.getFullYear();
    return before !== undefined && before !== TODAY_ISO;
  }

  function isoDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /* ——— Caricamento anno ——— */

  let lastRequest = 0;
  let dev = null; // strumenti della versione di prova, assenti in quella vera

  async function loadYear(year) {
    const request = ++lastRequest;
    showYear(year);
    try {
      const data = await api(`/api/year/${year}`);
      if (request !== lastRequest) return false; // nel frattempo è stato chiesto un altro anno
      state.year = year;
      state.entries = data.entries;
      if (data.dev && !dev) {
        const { setupDev } = await import("./dev.js");
        dev = setupDev({ state, api, openSheet, closeDetail, showToast, reload: () => loadYear(state.year), todayIso: () => TODAY_ISO });
        showYear(year);
      }
    } catch (error) {
      if (request !== lastRequest || error instanceof UnauthorizedError) return false;
      showYear(state.year);
      showToast(t("offline"));
      return false;
    }
    renderGrid();
    updateCta();
    return true;
  }

  function showYear(year) {
    yearLabel.textContent = year;
    nextBtn.disabled = year >= CURRENT_YEAR + (dev ? 1 : 0);
    prevBtn.disabled = year <= 1900;
    document.title = `DAYMARK — ${year}`;
  }

  /* ——— Griglia annuale ——— */

  const describe = (e) => (!e ? t("none") : e.is_special ? t("special") : `${t("rating")}: ${e.score}/5`);

  function makeCell(d, delay) {
    const key = isoDate(d);
    const cell = document.createElement("button");
    cell.type = "button";
    cell.dataset.date = key;
    cell.style.setProperty("--d", `${delay}ms`);
    cell.addEventListener("click", () => (dev && !state.entries[key] ? openSheet(key) : openDetail(key, cell)));
    dressCell(cell, d, state.entries[key]);
    return cell;
  }

  function dressCell(cell, d, e) {
    cell.className = "cell";
    delete cell.dataset.score;
    if (e?.is_special) cell.classList.add("special");
    else if (e) cell.dataset.score = e.score;
    if (e?.note) cell.classList.add("has-note");
    if (cell.dataset.date === TODAY_ISO) cell.classList.add("today");
    cell.setAttribute("aria-label", `${longDate(d)} — ${describe(e)}`);
  }

  const mondayFirst = (d) => (d.getDay() + 6) % 7; // lunedì = 0

  function renderGrid() {
    grid.classList.toggle("by-month", compact.matches);
    if (compact.matches) renderMonths();
    else renderWeeks();
    renderStats();
  }

  /** Desktop: una colonna per settimana. */
  function renderWeeks() {
    const { year } = state;
    const offset = mondayFirst(new Date(year, 0, 1));
    const cells = [];
    const labels = [];
    let col = 0;
    for (let i = 0; ; i++) {
      const d = new Date(year, 0, 1 + i);
      if (d.getFullYear() !== year) break;
      const row = (i + offset) % 7;
      col = Math.floor((i + offset) / 7);
      const cell = makeCell(d, col * 13 + row * 6);
      if (i === 0) cell.style.gridRow = row + 1; // i giorni prima del 1° gennaio restano vuoti
      cells.push(cell);
      if (d.getDate() === 1) {
        const span = document.createElement("span");
        span.textContent = monthLabel(d);
        span.style.setProperty("--w", col + 1);
        labels.push(span);
      }
    }
    $("grid-inner").style.setProperty("--weeks", col + 1);
    grid.replaceChildren(...cells);
    monthsEl.replaceChildren(...labels);

    // Lunedì 1 gennaio 2024: una settimana qualsiasi, per le iniziali dei giorni.
    $("dow").replaceChildren(...Array.from({ length: 7 }, (_, i) => {
      const span = document.createElement("span");
      span.textContent = formatDate(new Date(2024, 0, 1 + i), { weekday: "narrow" });
      return span;
    }));
  }

  /** Telefono: dodici piccoli mesi, come la vista anno di un calendario. */
  function renderMonths() {
    const { year } = state;
    grid.replaceChildren(...Array.from({ length: 12 }, (_, m) => {
      const month = document.createElement("section");
      month.className = "month";
      const title = document.createElement("h2");
      title.textContent = formatDate(new Date(year, m, 1), { month: "long" });
      title.style.setProperty("--d", `${m * 45}ms`);
      const days = document.createElement("div");
      days.className = "month-days";
      for (let day = 1; ; day++) {
        const d = new Date(year, m, day);
        if (d.getMonth() !== m) break;
        const cell = makeCell(d, m * 45 + day * 7);
        if (day === 1) cell.style.gridColumn = mondayFirst(d) + 1;
        days.append(cell);
      }
      month.append(title, days);
      return month;
    }));

    const today = grid.querySelector(".today");
    // Si parte da oggi, o dall'inizio per gli altri anni.
    if (today) today.scrollIntoView({ block: "center", behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* ——— Statistiche ——— */

  function renderStats() {
    const stats = yearStats(state.year, state.entries, TODAY_ISO);
    $("figures").replaceChildren(...yearFigures(state.year, stats, { t, formatDate, formatNumber }).map(({ value, label, total }) => {
      const item = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      if (total) {
        const small = document.createElement("small");
        small.textContent = ` / ${total}`;
        dd.append(small);
      }
      item.append(dt, dd);
      return item;
    }));
  }

  // Deve coincidere con il breakpoint in style.css.
  const compact = window.matchMedia("(max-width: 860px)");
  compact.addEventListener("change", renderGrid);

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

    $("detail-date").textContent = longDate(d);

    const ratingEl = $("detail-rating");
    ratingEl.replaceChildren();
    if (e && e.score) {
      const dot = document.createElement("i");
      dot.dataset.score = e.score;
      const n = document.createElement("span");
      n.className = "n";
      n.textContent = `${e.score} / 5`;
      ratingEl.append(dot, n);
    }
    ratingEl.hidden = !(e && e.score);

    $("detail-special").hidden = !(e && e.is_special);

    const noteEl = $("detail-note");
    noteEl.textContent = e ? e.note : t("none");
    noteEl.classList.toggle("dim", !e);
    noteEl.hidden = Boolean(e && !e.note);

    dev?.showActions(dateKey);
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
  let saving = false;

  function updateSaveState() {
    $("save").disabled = saving || (selectedScore === null && !specialOn);
  }

  let sheetDate = null; // il giorno mostrato nel titolo, anche se intanto passa la mezzanotte

  function openSheet(dateKey = TODAY_ISO, entry = null) {
    sheetDate = dateKey;
    selectedScore = entry?.score ?? null;
    specialOn = Boolean(entry?.is_special);
    $("note-input").value = entry?.note ?? "";
    $("sheet-title").textContent = longDate(new Date(`${dateKey}T00:00:00`));
    document.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.score) === selectedScore)));
    $("special-switch").setAttribute("aria-checked", String(specialOn));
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
    if (saving) return;
    saving = true;
    updateSaveState();
    const body = {
      date: sheetDate,
      score: selectedScore,
      is_special: specialOn,
      note: $("note-input").value.trim(),
    };
    try {
      const data = await api(dev ? "/api/dev/save" : "/api/entries", body);
      closeSheet();

      const year = Number(data.date.slice(0, 4));
      if (state.year !== year) {
        await loadYear(year);
      } else {
        state.entries[data.date] = data;
        paintCell(data.date, data);
        renderStats();
        updateCta();
      }
      showToast(t("saved"));
      const cell = cellFor(data.date);
      if (cell) {
        cell.classList.add("just-saved");
        cell.addEventListener("animationend", () => cell.classList.replace("just-saved", "settled"), { once: true });
      }
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      showToast(t(error.status === 409 ? "duplicate" : error.status ? "failed" : "offline"));
      // Già registrata da un altro dispositivo: mostra quella.
      if (error.status === 409) { closeSheet(); loadYear(CURRENT_YEAR); }
    } finally {
      saving = false;
      updateSaveState();
    }
  });

  function paintCell(dateKey, e) {
    const cell = cellFor(dateKey);
    if (cell) dressCell(cell, new Date(`${dateKey}T00:00:00`), e);
  }

  /* ——— CTA ——— */

  function updateCta() {
    const recorded = Boolean(state.entries[TODAY_ISO]);
    cta.classList.toggle("done", recorded && state.year === CURRENT_YEAR);
    cta.querySelector(".cta-label").textContent =
      t(recorded && state.year === CURRENT_YEAR ? "recorded" : "record");
  }

  cta.addEventListener("click", async () => {
    // Le giornate caricate sono quelle dell'anno mostrato: prima si torna a quello di oggi.
    if ((readToday() || state.year !== CURRENT_YEAR) && !(await loadYear(CURRENT_YEAR))) return;
    if (!state.entries[TODAY_ISO]) { openSheet(); return; }
    openDetail(TODAY_ISO, cellFor(TODAY_ISO));
  });

  // App lasciata aperta oltre la mezzanotte: al ritorno si passa al giorno nuovo.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && sheet.hidden && readToday()) loadYear(CURRENT_YEAR);
  });

  /* ——— Navigazione anno ——— */

  const shownYear = () => Number(yearLabel.textContent);
  prevBtn.addEventListener("click", () => loadYear(shownYear() - 1));
  nextBtn.addEventListener("click", () => loadYear(shownYear() + 1));

  /* ——— Esporta PDF ed esci ——— */

  exportBtn.addEventListener("click", async () => {
    exportBtn.disabled = true;
    try {
      const { downloadYearPdf } = await import("./pdf.js");
      await downloadYearPdf({
        year: state.year,
        entries: state.entries,
        today: isoDate(new Date()),
        i18n: { t, formatDate, formatNumber, locale: language(), rtl: isRtl() },
      });
    } catch {
      showToast(t("failed"));
    } finally {
      exportBtn.disabled = false;
    }
  });

  $("logout").addEventListener("click", async () => {
    try {
      await api("/api/logout", {});
      location.replace("/login");
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) showToast(t("offline"));
    }
  });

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

  setupLanguage(() => { renderGrid(); updateCta(); });
  updateCta();
  setupWave(grid, $("grid-inner"));
  loadYear(CURRENT_YEAR);
})();
