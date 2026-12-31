import { yearFigures, yearStats } from "./stats.js";

const SCORE_COLORS = ["#C95D57", "#E9A29A", "#F0D58A", "#A7C9A6", "#387A50"];
const SPECIAL = "#527FAF";
const EMPTY = "#ECE9E3";
const INK = "#1D1D1F";
const GRAY = "#8A8A8E";
const PAPER = "#FBFAF8";
const TEXT = "#424245";

const [W, H] = [841.89, 595.28]; // A4 orizzontale, come la griglia sul desktop
const M = 56;
const DAY = 86400000;

/** Divide il testo in righe. measure restituisce la larghezza di una stringa. */
export function wrap(text, width, measure, locale) {
  const words = new Intl.Segmenter(locale, { granularity: "word" });
  const letters = new Intl.Segmenter(locale, { granularity: "grapheme" });
  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    let used = 0;
    const push = (part, size) => {
      if (line && used + size > width) { lines.push(line.trimEnd()); line = ""; used = 0; if (!part.trim()) return; }
      line += part;
      used += size;
    };
    for (const { segment } of words.segment(paragraph)) {
      const size = measure(segment);
      if (size <= width) push(segment, size);
      else for (const { segment: letter } of letters.segment(segment)) push(letter, measure(letter));
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

/**
 * Pagina 1: l'anno e le sue statistiche. Pagine successive: solo le giornate con una descrizione.
 * canvasText disegna ciò che i font standard del PDF non hanno (altri alfabeti, emoji).
 */
export async function buildYearPdf(PDFLib, { year, entries, today, i18n, canvasText }) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const { formatDate, locale, rtl } = i18n;
  const doc = await PDFDocument.create();
  doc.setTitle(`DAYMARK ${year}`);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const latin = new Set(regular.getCharacterSet());
  const color = (hex) => rgb(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
  const isLatin = (s) => [...s].every((ch) => latin.has(ch.codePointAt(0)));

  let page;
  const newPage = () => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: color(PAPER) });
  };
  // Nelle lingue da destra a sinistra tutta la pagina è speculare.
  const mirror = (x, width = 0) => (rtl ? W - x - width : x);

  /** Scrive una riga. x è il lato iniziale; con end: true, quello finale. */
  async function text(s, x, y, size, { font = regular, hex = INK, end = false } = {}) {
    if (!s) return;
    if (isLatin(s)) {
      const width = font.widthOfTextAtSize(s, size);
      page.drawText(s, { x: mirror(end ? x - width : x, width), y, size, font, color: color(hex) });
      return;
    }
    const image = await canvasText.draw(s, { size, bold: font === bold, hex, rtl });
    const png = await doc.embedPng(image.png);
    page.drawImage(png, { x: mirror(end ? x - image.width : x, image.width), y: y - image.descent, width: image.width, height: image.height });
  }

  function box(x, bottom, size, r, hex) {
    const k = size - r;
    page.drawSvgPath(
      `M${r},0 L${k},0 Q${size},0 ${size},${r} L${size},${k} Q${size},${size} ${k},${size} L${r},${size} Q0,${size} 0,${k} L0,${r} Q0,0 ${r},0 Z`,
      { x: mirror(x, size), y: bottom + size, color: color(hex) },
    );
  }

  /* ——— Pagina 1 ——— */

  newPage();
  const top = H - M - 10;
  let x = rtl ? W - M - [..."DAYMARK"].reduce((w, ch) => w + bold.widthOfTextAtSize(ch, 13) + 5, -5) : M;
  for (const ch of "DAYMARK") {
    page.drawText(ch, { x, y: top, size: 13, font: bold, color: color(INK) });
    x += bold.widthOfTextAtSize(ch, 13) + 5;
  }
  await text(String(year), W - M, top, 13, { hex: GRAY, end: true });

  const start = Date.UTC(year, 0, 1);
  const offset = (new Date(start).getUTCDay() + 6) % 7; // lunedì = 0
  const total = (Date.UTC(year + 1, 0, 1) - start) / DAY;
  const weeks = Math.ceil((offset + total) / 7);
  const pitch = (W - 2 * M) / (weeks - 0.18);
  const cell = pitch * 0.82;
  const gridTop = 410;

  for (let i = 0; i < total; i++) {
    const day = new Date(start + i * DAY);
    const cx = M + Math.floor((i + offset) / 7) * pitch;
    const cy = gridTop - ((i + offset) % 7) * pitch - cell;
    if (day.getUTCDate() === 1) await text(formatDate(day, { month: "short", timeZone: "UTC" }), cx, gridTop + 9, 7.5, { hex: GRAY });
    const e = entries[day.toISOString().slice(0, 10)];
    box(cx, cy, cell, cell * 0.28, !e ? EMPTY : e.is_special ? SPECIAL : SCORE_COLORS[e.score - 1]);
    // Il pallino indica che c'è una descrizione, come nella pagina.
    if (e?.note) {
      const strong = e.is_special || e.score === 1 || e.score === 5;
      page.drawCircle({ x: mirror(cx + cell / 2), y: cy + cell / 2, size: cell * 0.14, color: strong ? rgb(1, 1, 1) : color(INK), opacity: strong ? 0.92 : 0.34 });
    }
  }

  const stats = yearStats(year, entries, today);
  const figures = yearFigures(year, stats, i18n);
  const column = (W - 2 * M) / figures.length;
  for (const [i, { value, label, total: outOf }] of figures.entries()) {
    const fx = M + i * column;
    await text(value, fx, 196, 30, { font: bold });
    if (outOf) await text(rtl ? `${outOf} / ` : ` / ${outOf}`, fx + bold.widthOfTextAtSize(value, 30) + 2, 196, 13, { hex: GRAY });
    await text(label, fx, 176, 9.5, { hex: GRAY });
  }

  // Quanto pesa ogni voto nell'anno: fa anche da legenda.
  const rated = stats.counts.reduce((a, b) => a + b, 0);
  if (rated) {
    const present = stats.counts.map((count, i) => ({ count, hex: SCORE_COLORS[i] })).filter((s) => s.count);
    const room = W - 2 * M - (present.length - 1) * 3;
    let bx = M;
    for (const { count, hex } of present) {
      const width = (room * count) / rated;
      page.drawRectangle({ x: mirror(bx, width), y: 128, width, height: 5, color: color(hex) });
      bx += width + 3;
    }
  }

  /* ——— Descrizioni ——— */

  const SIZE = 10;
  const LEADING = 15.5;
  const textX = M + 150;
  let y = 0;
  for (const key of Object.keys(entries).sort()) {
    const e = entries[key];
    const note = e.note.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, "  ").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim();
    if (!note) continue;
    const measure = isLatin(note.replaceAll("\n", ""))
      ? (s) => regular.widthOfTextAtSize(s, SIZE)
      : (s) => canvasText.measure(s, SIZE);
    const lines = wrap(note, W - M - textX, measure, locale);
    if (y - Math.min(lines.length, 2) * LEADING < M) { newPage(); y = H - M - 10; }
    box(M, y - 0.5, 8, 2.2, e.is_special ? SPECIAL : SCORE_COLORS[e.score - 1]);
    await text(formatDate(new Date(`${key}T00:00:00Z`), { day: "numeric", month: "long", timeZone: "UTC" }), M + 16, y, SIZE, { font: bold });
    for (const line of lines) {
      if (y < M) { newPage(); y = H - M - 10; }
      await text(line, textX, y, SIZE, { hex: TEXT });
      y -= LEADING;
    }
    y -= 14;
  }
  return doc.save();
}

/* ——— Nel browser ——— */

const FAMILY = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';

function createCanvasText() {
  const SCALE = 4; // nitido anche in stampa
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const setFont = (size, bold) => { ctx.font = `${bold ? 700 : 400} ${size}px ${FAMILY}`; };
  return {
    measure(s, size) { setFont(size, false); return ctx.measureText(s).width; },
    async draw(s, { size, bold, hex, rtl }) {
      setFont(size, bold);
      const width = Math.ceil(ctx.measureText(s).width) + 1;
      const height = Math.ceil(size * 1.6);
      const descent = size * 0.45;
      canvas.width = width * SCALE;
      canvas.height = height * SCALE;
      ctx.scale(SCALE, SCALE);
      setFont(size, bold);
      ctx.fillStyle = hex;
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = "start";
      ctx.fillText(s, rtl ? width : 0, height - descent);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      return { png: await blob.arrayBuffer(), width, height, descent };
    },
  };
}

function loadLibrary() {
  if (window.PDFLib) return window.PDFLib;
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vendor/pdf-lib.min.js";
    script.onload = () => resolve(window.PDFLib);
    script.onerror = () => { script.remove(); reject(new Error("libreria PDF non disponibile")); };
    document.head.append(script);
  });
}

export async function downloadYearPdf(options) {
  const bytes = await buildYearPdf(await loadLibrary(), { ...options, canvasText: createCanvasText() });
  const file = new File([bytes], `daymark-${options.year}.pdf`, { type: "application/pdf" });

  // Nell'app installata su iPhone i download non sono affidabili: si usa il foglio di condivisione.
  const installed = matchMedia("(display-mode: standalone)").matches && matchMedia("(pointer: coarse)").matches;
  if (installed && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (error) { if (error.name === "AbortError") return; }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
