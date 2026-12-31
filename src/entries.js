import { fail, json } from "./http.js";
import { insertPhoto, isPhoto } from "./photos.js";

const MAX_NOTE = 2000;
// Il fuso più avanti al mondo è UTC+14: "oggi" sul dispositivo non può superarlo.
const latestDate = () => new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10);

function isRealDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const toEntry = (row) => ({
  date: row.entry_date,
  score: row.score,
  note: row.note,
  is_special: Boolean(row.is_special),
  photo: Boolean(row.photo),
});

export async function getYear(env, year, extra = {}) {
  if (year < 1900 || year > Number(latestDate().slice(0, 4)) + 1) return fail("invalid_year", 404);
  const { results } = await env.DB.prepare(
    `SELECT entry_date, score, note, is_special,
       EXISTS (SELECT 1 FROM photos WHERE photos.entry_date = day_entries.entry_date) AS photo
     FROM day_entries WHERE entry_date BETWEEN ? AND ? ORDER BY entry_date`,
  ).bind(`${year}-01-01`, `${year}-12-31`).all();
  return json({ ...extra, year, entries: Object.fromEntries(results.map((r) => [r.entry_date, toEntry(r)])) });
}

/** Controlla una giornata ricevuta. Restituisce { error } oppure { entry }. */
export function parseEntry(data, latest = latestDate()) {
  const { date, score = null, is_special = false, note = "", photo } = data || {};
  if (!isRealDate(date) || date < "1900-01-01" || date > latest) return { error: "invalid_date" };
  if (score !== null && !(Number.isInteger(score) && score >= 1 && score <= 5)) return { error: "invalid_score" };
  if (typeof is_special !== "boolean") return { error: "invalid_special" };
  if (note !== null && typeof note !== "string") return { error: "invalid_note" };
  if (photo != null && !isPhoto(photo)) return { error: "invalid_photo" };
  if (score === null && !is_special) return { error: "score_or_special_required" };
  return { entry: { date, score, is_special, note: (note || "").trim().slice(0, MAX_NOTE), photo } };
}

export async function createEntry(request, env) {
  const { error, entry } = parseEntry(await request.json().catch(() => null));
  if (error) return fail(error, 400);

  const statements = [
    env.DB.prepare("INSERT INTO day_entries (entry_date, score, note, is_special) VALUES (?, ?, ?, ?)")
      .bind(entry.date, entry.score, entry.note, entry.is_special ? 1 : 0),
  ];
  if (entry.photo) statements.push(insertPhoto(env, entry.date, entry.photo));
  try {
    // Un'unica transazione: se la giornata esiste già, non si tocca nemmeno la foto.
    await env.DB.batch(statements);
  } catch (e) {
    if (/UNIQUE constraint/i.test(e.message)) return fail("already_recorded", 409);
    throw e;
  }
  return json({ ...entry, photo: Boolean(entry.photo) }, 201);
}
