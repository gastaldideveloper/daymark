/* Versione di prova: modifica libera di qualsiasi giorno, su un database separato.
   Servono sia DEV_MODE (impostata solo da `npm run prova`) sia un indirizzo locale:
   online queste rotte non esistono, nemmeno impostando la variabile per errore. */
import { parseEntry } from "./entries.js";
import { fail, json } from "./http.js";
import { insertPhoto } from "./photos.js";

const LATEST = "2100-12-31";

export const isDev = (url, env) => env.DEV_MODE === "1" && ["localhost", "127.0.0.1"].includes(url.hostname);

const upsert = (env, e) => env.DB.prepare(
  `INSERT INTO day_entries (entry_date, score, note, is_special) VALUES (?, ?, ?, ?)
   ON CONFLICT (entry_date) DO UPDATE SET score = excluded.score, note = excluded.note, is_special = excluded.is_special`,
).bind(e.date, e.score, e.note, e.is_special ? 1 : 0);

export async function handleDev(path, request, env) {
  const data = (await request.json().catch(() => null)) || {};

  if (path === "/api/dev/save") {
    const { error, entry } = parseEntry(data, LATEST);
    if (error) return fail(error, 400);
    // photo assente: resta quella che c'è; null: si toglie.
    const statements = [upsert(env, entry)];
    if (entry.photo) statements.push(insertPhoto(env, entry.date, entry.photo));
    else if (entry.photo === null) statements.push(env.DB.prepare("DELETE FROM photos WHERE entry_date = ?").bind(entry.date));
    await env.DB.batch(statements);
    const kept = await env.DB.prepare("SELECT 1 FROM photos WHERE entry_date = ?").bind(entry.date).first();
    return json({ ...entry, photo: Boolean(kept) });
  }

  if (path === "/api/dev/delete") {
    await env.DB.prepare("DELETE FROM day_entries WHERE entry_date = ?").bind(String(data.date)).run();
    return json({ ok: true });
  }

  // Sostituisce l'anno intero con le giornate ricevute; un elenco vuoto lo svuota.
  if (path === "/api/dev/year") {
    const { year, entries } = data;
    if (!Number.isInteger(year) || !Array.isArray(entries)) return fail("invalid_year", 400);
    const parsed = entries.map((e) => parseEntry(e, LATEST));
    if (parsed.some((p) => p.error || !p.entry.date.startsWith(`${year}-`))) return fail("invalid_entries", 400);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM day_entries WHERE entry_date BETWEEN ? AND ?").bind(`${year}-01-01`, `${year}-12-31`),
      ...parsed.map((p) => upsert(env, p.entry)),
      ...parsed.filter((p) => p.entry.photo).map((p) => insertPhoto(env, p.entry.date, p.entry.photo)),
    ]);
    return json({ ok: true });
  }

  return fail("not_found", 404);
}
