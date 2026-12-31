import { photoForPdf } from "./photo.js";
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
 * Pagina 1: l'anno e le sue statistiche. Poi l'album: solo le giornate con una foto o una descrizione.
 * loadPhoto restituisce il JPEG di una giornata.
 * canvasText disegna ciò che i font standard del PDF non hanno (altri alfabeti, emoji).
 */
export async function buildYearPdf(PDFLib, { year, entries, today, i18n, canvasText, loadPhoto, onProgress = () => {} }) {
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

  const widthOf = (s, size, font = regular) => (isLatin(s) ? font.widthOfTextAtSize(s, size) : canvasText.measure(s, size, font === bold));

  /** Scrive una riga. x è il lato iniziale; con end: true quello finale, con center: true il centro. */
  async function text(s, x, y, size, { font = regular, hex = INK, end = false, center = false } = {}) {
    if (!s) return;
    if (center) x -= widthOf(s, size, font) / 2;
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
    // Il pallino indica che c'è una descrizione o una foto, come nella pagina.
    if (e?.note || e?.photo) {
      const strong = e.is_special || e.score === 1 || e.score === 5;
      page.drawCircle({ x: mirror(cx + cell / 2), y: cy + cell / 2, size: cell * 0.14, color: strong ? rgb(1, 1, 1) : color(INK), opacity: strong ? 0.92 : 0.34 });
    }
  }

  const stats = yearStats(year, entries, today);
  const figures = yearFigures(year, stats, i18n);
  const column = (W - 2 * M) / figures.length;
  for (const [i, { value, label, total: outOf }] of figures.entries()) {
    const middle = M + (i + 0.5) * column;
    const suffix = outOf ? (rtl ? `${outOf} / ` : ` / ${outOf}`) : "";
    const valueWidth = widthOf(value, 21);
    const from = middle - (valueWidth + widthOf(suffix, 12)) / 2;
    await text(value, from, 176, 21);
    await text(suffix, from + valueWidth + 1, 176, 12, { hex: GRAY });
    await text(label, middle, 157, 9, { hex: GRAY, center: true });
  }

  const legend = [...SCORE_COLORS, SPECIAL];
  legend.forEach((hex, i) => box(W / 2 + (i - legend.length / 2) * 12 + 2, 92, 8, 2.2, hex));

  /* ——— Album ——— */

  const COLUMNS = 3;
  const GUTTER = 26;
  const WIDTH = (W - 2 * M - GUTTER * (COLUMNS - 1)) / COLUMNS;
  const PHOTO = 150; // altezza massima
  const SIZE = 9;
  const LEADING = 13.2;
  const TOP = H - M;

  const clean = (note) => note.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, "  ")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim();
  const days = Object.keys(entries).sort()
    .map((key) => ({ key, ...entries[key], note: clean(entries[key].note) }))
    .filter((e) => e.note || e.photo);

  async function prepare(e) {
    let image = null;
    if (e.photo) {
      const jpeg = await doc.embedJpg(await loadPhoto(e.key));
      // La foto non viene mai tagliata: si adatta alla colonna.
      const scale = Math.min(WIDTH / jpeg.width, PHOTO / jpeg.height);
      image = { jpeg, width: jpeg.width * scale, height: jpeg.height * scale };
    }
    const lines = e.note ? wrap(e.note, WIDTH, (s) => widthOf(s, SIZE), locale) : [];
    const height = (image ? image.height + 9 : 0) + SIZE + (lines.length ? 4 + lines.length * LEADING : 0);
    return { ...e, image, lines, height };
  }

  // Impaginazione a incastro: ogni giornata va nella colonna più libera, così non restano vuoti.
  let free = []; // bordo superiore libero di ogni colonna
  const openPage = () => { newPage(); free = Array(COLUMNS).fill(TOP); };
  const freest = () => free.reduce((best, y, n) => (y > free[best] + 0.5 ? n : best), 0);

  async function place(card) {
    const tooLong = card.height > TOP - M; // non starebbe nemmeno in una colonna vuota
    if (!free.length || (tooLong ? free.some((y) => y < TOP) : free[freest()] - card.height < M)) openPage();
    let column = freest();
    let x = M + column * (WIDTH + GUTTER);
    let y = free[column];
    if (card.image) {
      const { jpeg, width, height } = card.image;
      page.drawImage(jpeg, { x: mirror(x, width), y: y - height, width, height });
      y -= height + 9;
    }
    y -= SIZE;
    box(x, y - 0.3, 7.5, 2.1, card.is_special ? SPECIAL : SCORE_COLORS[card.score - 1]);
    await text(formatDate(new Date(`${card.key}T00:00:00Z`), { day: "numeric", month: "long", timeZone: "UTC" }), x + 13, y, SIZE, { font: bold });
    if (card.lines.length) y -= 4;
    for (const line of card.lines) {
      if (y - LEADING < M - 1) { // prosegue in cima alla colonna dopo
        free[column] = M;
        column = column + 1;
        if (column === COLUMNS) { openPage(); column = 0; }
        x = M + column * (WIDTH + GUTTER);
        y = TOP;
      }
      y -= LEADING;
      await text(line, x, y, SIZE, { hex: TEXT });
    }
    free[column] = y - 26;
  }

  const BATCH = 6; // foto caricate insieme
  for (let i = 0; i < days.length; i += BATCH) {
    for (const card of await Promise.all(days.slice(i, i + BATCH).map(prepare))) await place(card);
    onProgress(Math.min(1, (i + BATCH) / days.length));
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
    measure(s, size, bold = false) { setFont(size, bold); return ctx.measureText(s).width; },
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

export async function createYearPdf(options) {
  const bytes = await buildYearPdf(await loadLibrary(), {
    ...options,
    canvasText: createCanvasText(),
    loadPhoto: (date) => photoForPdf(date, PAPER),
  });
  return new File([bytes], `daymark-${options.year}.pdf`, { type: "application/pdf" });
}

/** Consegna il file. Restituisce false se il browser vuole un altro tocco prima di condividere. */
export async function deliverPdf(file) {
  // Nell'app installata su iPhone i download non sono affidabili: si usa il foglio di condivisione.
  const installed = matchMedia("(display-mode: standalone)").matches && matchMedia("(pointer: coarse)").matches;
  if (installed && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (error) {
      if (error.name === "AbortError") return true;
      if (error.name === "NotAllowedError") return false;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return true;
}
