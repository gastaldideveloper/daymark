import assert from "node:assert/strict";
import { test } from "node:test";
import { yearFigures, yearStats } from "../public/js/stats.js";

const make = (...rows) => Object.fromEntries(rows.map(([date, score, is_special = false]) => [date, { date, score, is_special, note: "" }]));

test("anno in corso: media, ultimi 30 giorni e giorni trascorsi", () => {
  const entries = make(["2026-01-01", 1], ["2026-01-30", 2], ["2026-01-31", 5], ["2026-03-01", 4], ["2026-02-10", null, true]);
  const s = yearStats(2026, entries, "2026-03-01");
  assert.equal(s.average, 3);
  assert.equal(s.last30, 4.5); // dal 31 gennaio al 1° marzo
  assert.deepEqual([s.recorded, s.elapsed, s.specials, s.current], [5, 60, 1, true]);
  assert.deepEqual(s.counts, [1, 1, 0, 1, 1]);
});

test("anno passato e anno vuoto", () => {
  const past = yearStats(2024, make(["2024-05-01", 5], ["2024-06-01", 2]), "2026-03-01");
  assert.deepEqual([past.elapsed, past.bestMonth, past.last30, past.current], [366, 4, null, false]);
  const empty = yearStats(2026, {}, "2026-01-01");
  assert.deepEqual([empty.average, empty.last30, empty.bestMonth, empty.elapsed], [null, null, null, 1]);
});

test("le cifre mostrate cambiano tra anno in corso e anno passato", () => {
  const i18n = { t: (k) => k, formatNumber: (n, d = 0) => n.toFixed(d), formatDate: (d) => `mese ${d.getMonth() + 1}` };
  const show = (year, entries, today) => yearFigures(year, yearStats(year, entries, today), i18n).map((f) => [f.label, f.value, f.total]);
  assert.deepEqual(show(2026, make(["2026-01-01", 4], ["2026-01-02", 3]), "2026-01-10"), [
    ["average", "3.5", undefined], ["last30", "3.5", undefined], ["days", "2", "10"], ["specials", "0", undefined],
  ]);
  assert.deepEqual(show(2024, make(["2024-05-01", 5]), "2026-01-10")[1], ["bestMonth", "mese 5", undefined]);
  assert.equal(show(2024, {}, "2026-01-10")[1][1], "–");
});
