import { fail } from "./http.js";

// Il browser riduce le foto a circa 200 KB; oltre questo limite (750 KB) non è una nostra foto.
const MAX_BASE64 = 1_000_000;

const decode = (base64) =>
  Uint8Array.fromBase64 ? Uint8Array.fromBase64(base64) : Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** Vero solo per un JPEG in base64 di dimensioni ragionevoli. */
export function isPhoto(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > MAX_BASE64) return false;
  try {
    const bytes = decode(value);
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  } catch {
    return false;
  }
}

export async function getPhoto(env, date) {
  const row = await env.DB.prepare("SELECT data FROM photos WHERE entry_date = ?").bind(date).first();
  if (!row) return fail("not_found", 404);
  return new Response(decode(row.data), { headers: { "Content-Type": "image/jpeg" } });
}

export const insertPhoto = (env, date, data) =>
  env.DB.prepare("INSERT INTO photos (entry_date, data) VALUES (?1, ?2) ON CONFLICT (entry_date) DO UPDATE SET data = ?2").bind(date, data);
