import assert from "node:assert/strict";
import { test } from "node:test";
import PDFLib from "pdf-lib";
import { buildYearPdf, wrap } from "../public/js/pdf.js";
import { JPEG } from "./fixtures.js";

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const entry = (date, over) => ({ date, score: 3, note: "", is_special: false, ...over });
const byDate = (...list) => Object.fromEntries(list.map((e) => [e.date, e]));

async function build(entries, { year = 2026, rtl = false, label } = {}) {
  const drawn = [];
  const loaded = [];
  const bytes = await buildYearPdf(PDFLib, {
    year, entries, today: "2026-12-31",
    loadPhoto: async (date) => { loaded.push(date); return new Uint8Array(Buffer.from(JPEG, "base64")); },
    i18n: {
      t: (key) => label ?? key, locale: "it", rtl,
      formatDate: (d, o) => new Intl.DateTimeFormat("it", o).format(d),
      formatNumber: (n, digits) => n.toFixed(digits ?? 0),
    },
    canvasText: {
      measure: (s, size) => s.length * size * 0.6,
      draw: async (s) => { drawn.push(s); return { png: PIXEL, width: 10, height: 10, descent: 2 }; },
    },
  });
  return { drawn, loaded, pages: (await PDFLib.PDFDocument.load(bytes)).getPageCount() };
}

test("senza descrizioni il PDF è una sola pagina", async () => {
  assert.equal((await build({})).pages, 1);
  assert.equal((await build(byDate(entry("2026-01-02"), entry("2026-06-15", { score: null, is_special: true })))).pages, 1);
  assert.equal((await build(byDate(entry("2012-12-31")), { year: 2012 })).pages, 1); // 54 settimane
});

test("le lettere accentate restano testo, emoji e altri alfabeti passano dal canvas", async () => {
  const latin = await build(byDate(entry("2026-01-02", { note: "Perché no? – «ciao» … €\t\u0007\r\nfine" })));
  assert.deepEqual(latin, { drawn: [], loaded: [], pages: 2 });
  const other = await build(byDate(entry("2026-01-02", { note: "Mare 🌊" }), entry("2026-01-03", { note: "日本" })), { rtl: true });
  assert.deepEqual(other.drawn, ["Mare 🌊", "日本"]);
});

test("note lunghe e parole infinite vanno su più pagine", async () => {
  const list = Array.from({ length: 28 }, (_, i) => entry(`2028-02-${String(i + 1).padStart(2, "0")}`, { note: i % 2 ? "parola ".repeat(280) : "x".repeat(2000) }));
  assert.ok((await build(byDate(...list), { year: 2028 })).pages > 5);
});

test("l'a capo non supera la larghezza e non perde testo", () => {
  const measure = (s) => s.length;
  const lines = wrap("uno due tre quattro abcdefghijklmnop\n\nfine", 10, measure, "it");
  assert.ok(lines.every((l) => l.length <= 10), JSON.stringify(lines));
  assert.equal(lines.join("").replace(/\s/g, ""), "unoduetrequattroabcdefghijklmnopfine");
  assert.ok(lines.includes(""));
});

test("l'album mette sei giornate con foto per pagina e carica solo quelle che servono", async () => {
  const days = (n, over) => Array.from({ length: n }, (_, i) => entry(`2026-03-${String(i + 1).padStart(2, "0")}`, over));
  const six = await build(byDate(...days(6, { photo: true, note: "Due righe" }), entry("2026-05-01")));
  assert.deepEqual([six.pages, six.loaded.length], [2, 6]);
  assert.equal((await build(byDate(...days(7, { photo: true, note: "Due righe" })))).pages, 3);
  assert.equal((await build(byDate(...days(1, { photo: true })))).pages, 2);
});

test("una descrizione più lunga della colonna prosegue senza perdere testo", async () => {
  const long = (offset) => Array.from({ length: 2000 }, (_, i) => "春夏秋冬日月山川"[(i + offset) % 8]).join("");
  const one = await build(byDate(entry("2026-03-01", { note: long(0), photo: true }), entry("2026-03-02", { note: "breve" })));
  assert.equal(one.drawn.join(""), long(0));
  assert.equal(one.pages, 2); // continua nella colonna accanto
  const three = await build(byDate(...[1, 2, 3].map((d) => entry(`2026-03-0${d}`, { note: long(d) }))));
  assert.equal(three.drawn.join(""), long(1) + long(2) + long(3));
  assert.equal(three.pages, 4);
});
