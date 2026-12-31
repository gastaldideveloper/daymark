const DAY = 86400;
const SESSION_DAYS = 90;
const RENEW_BELOW_DAYS = 75;
const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW = 15 * 60;
const MIN_PASSWORD = 8;

const encoder = new TextEncoder();
const now = () => Math.floor(Date.now() / 1000);
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

export const isConfigured = (env) =>
  typeof env.APP_PASSWORD === "string" && env.APP_PASSWORD.length >= MIN_PASSWORD;

async function hmac(key, message) {
  const k = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, encoder.encode(message)));
}

/** Confronto a tempo costante: si confrontano digest di lunghezza fissa. */
export async function passwordMatches(given, expected) {
  const key = crypto.randomUUID();
  const [a, b] = await Promise.all([hmac(key, given), hmac(key, expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/* ——— Cookie ——— */

// Il prefisso __Host- richiede HTTPS: in locale, su http, si usa un nome semplice.
const isHttps = (request) => new URL(request.url).protocol === "https:";
const cookieName = (request) => (isHttps(request) ? "__Host-daymark" : "daymark");

function cookie(request, token, maxAge) {
  const secure = isHttps(request) ? "; Secure" : "";
  return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function readToken(request) {
  const name = `${cookieName(request)}=`;
  const found = (request.headers.get("Cookie") || "").split(/;\s*/).find((c) => c.startsWith(name));
  const token = found?.slice(name.length);
  return /^[0-9a-f]{64}$/.test(token || "") ? token : null;
}

/* ——— Sessioni ——— */

const sessionId = async (env, token) => hex(await hmac(token, env.APP_PASSWORD));

export async function createSession(request, env) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const id = await sessionId(env, token);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now()),
    env.DB.prepare("INSERT INTO sessions (id, expires_at) VALUES (?, ?)").bind(id, now() + SESSION_DAYS * DAY),
  ]);
  return cookie(request, token, SESSION_DAYS * DAY);
}

/** Restituisce null senza sessione valida; setCookie è presente quando va rinnovata. */
export async function getSession(request, env) {
  const token = readToken(request);
  if (!token) return null;
  const id = await sessionId(env, token);
  const row = await env.DB.prepare("SELECT expires_at FROM sessions WHERE id = ? AND expires_at > ?").bind(id, now()).first();
  if (!row) return null;
  if (row.expires_at - now() > RENEW_BELOW_DAYS * DAY) return { id };
  await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(now() + SESSION_DAYS * DAY, id).run();
  return { id, setCookie: cookie(request, token, SESSION_DAYS * DAY) };
}

export async function endSession(request, env, session) {
  if (session) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(session.id).run();
  return cookie(request, "", 0);
}

/* ——— Limite dei tentativi ——— */

/** In IPv6 una persona dispone di un'intera rete /64: conta la rete, non l'indirizzo. */
export function clientKey(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  if (tail !== undefined) {
    const right = tail ? tail.split(":") : [];
    while (left.length + right.length < 8) left.push("0");
    left.push(...right);
  }
  return left.slice(0, 4).map((part) => parseInt(part, 16).toString(16)).join(":");
}

/** Conta il tentativo prima di verificare la password. Restituisce i secondi di attesa, 0 se può procedere. */
export async function registerAttempt(env, key) {
  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO login_attempts (ip, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT (ip) DO UPDATE SET
       count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count + 1 END,
       reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
     RETURNING count, reset_at`,
  ).bind(key, t + ATTEMPT_WINDOW, t).first();
  return row.count > MAX_ATTEMPTS ? row.reset_at - t : 0;
}

export const clearAttempts = (env, key) =>
  env.DB.prepare("DELETE FROM login_attempts WHERE ip = ? OR reset_at <= ?").bind(key, now()).run();
