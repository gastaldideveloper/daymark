import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { getPlatformProxy } from "wrangler";
import { clientKey } from "../src/auth.js";
import worker from "../src/index.js";
import { JPEG } from "./fixtures.js";

const PASSWORD = "una-password-di-prova";
const ORIGIN = "https://daymark.test";
let proxy, env;

before(async () => {
  proxy = await getPlatformProxy({ persist: false, envFiles: [] });
  const folder = new URL("../migrations/", import.meta.url);
  const files = (await readdir(folder)).sort();
  const sql = (await Promise.all(files.map((f) => readFile(new URL(f, folder), "utf8")))).join("\n").replace(/^--.*$/gm, "");
  for (const statement of sql.split(";").map((s) => s.trim()).filter(Boolean)) await proxy.env.DB.prepare(statement).run();
});
after(() => proxy.dispose());

beforeEach(async () => {
  env = {
    DB: proxy.env.DB,
    APP_PASSWORD: PASSWORD,
    ASSETS: { fetch: async (r) => new Response(`page:${new URL(r.url).pathname}`) },
  };
  await env.DB.batch(["photos", "day_entries", "sessions", "login_attempts"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});

const call = (path, { method = "GET", body, cookie, headers = {} } = {}) =>
  worker.fetch(new Request(ORIGIN + path, {
    method,
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(cookie && { Cookie: cookie }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
const post = (path, body, options) => call(path, { method: "POST", body, ...options });
const signIn = async () => (await post("/api/login", { password: PASSWORD })).headers.get("Set-Cookie").split(";")[0];
const utcDate = (offsetHours) => new Date(Date.now() + offsetHours * 3600e3).toISOString().slice(0, 10);

test("senza login non si legge né si scrive nulla", async () => {
  assert.equal((await call("/api/year/2026")).status, 401);
  assert.equal((await post("/api/entries", { date: "2026-01-02", score: 4 })).status, 401);
  const home = await call("/");
  assert.equal(home.status, 302);
  assert.equal(home.headers.get("Location"), "/login");
  assert.equal(await (await call("/login")).text(), "page:/login");
});

test("il login crea un cookie protetto di 90 giorni", async () => {
  const res = await post("/api/login", { password: PASSWORD });
  assert.equal(res.status, 200);
  const cookie = res.headers.get("Set-Cookie");
  for (const part of ["__Host-daymark=", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=7776000"]) assert.ok(cookie.includes(part), part);
  const session = cookie.split(";")[0];
  assert.equal(await (await call("/", { cookie: session })).text(), "page:/");
  assert.equal((await call("/login", { cookie: session })).headers.get("Location"), "/");
  const { id } = await env.DB.prepare("SELECT id FROM sessions").first();
  assert.ok(!cookie.includes(id));
});

test("password sbagliata, vuota o di tipo errato", async () => {
  for (const password of ["sbagliata", "", null, 42, [PASSWORD]]) {
    assert.equal((await post("/api/login", { password })).status, 401);
  }
});

test("dopo 10 tentativi si aspetta, anche con la password giusta", async () => {
  const headers = { "CF-Connecting-IP": "203.0.113.9" };
  for (let i = 0; i < 10; i++) assert.equal((await post("/api/login", { password: "no" }, { headers })).status, 401);
  const blocked = await post("/api/login", { password: PASSWORD }, { headers });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
  assert.equal((await post("/api/login", { password: PASSWORD }, { headers: { "CF-Connecting-IP": "203.0.113.10" } })).status, 200);
  await env.DB.prepare("UPDATE login_attempts SET reset_at = 1").run();
  assert.equal((await post("/api/login", { password: PASSWORD }, { headers })).status, 200);
});

test("gli indirizzi IPv6 della stessa rete contano insieme", () => {
  const key = (ip) => clientKey(new Request(ORIGIN, { headers: { "CF-Connecting-IP": ip } }));
  assert.equal(key("2001:db8:1:2:aaaa::1"), key("2001:0db8:1:2:bbbb:1:2:3"));
  assert.notEqual(key("2001:db8:1:2::1"), key("2001:db8:1:3::1"));
  assert.equal(key("2001:db8::1"), "2001:db8:0:0");
});

test("senza una password valida l'app resta chiusa", async () => {
  const cookie = await signIn();
  for (const value of [undefined, "", "corta"]) {
    env.APP_PASSWORD = value;
    assert.equal((await post("/api/login", { password: value ?? "" })).status, 503);
    assert.equal((await call("/api/year/2026", { cookie })).status, 401);
  }
});

test("cambiare password, uscire o scadere chiude la sessione", async () => {
  const [a, b] = [await signIn(), await signIn()];
  assert.equal((await post("/api/logout", {}, { cookie: a })).status, 200);
  assert.equal((await call("/api/year/2026", { cookie: a })).status, 401);
  assert.equal((await call("/api/year/2026", { cookie: b })).status, 200);
  env.APP_PASSWORD = "un-altra-password";
  assert.equal((await call("/api/year/2026", { cookie: b })).status, 401);
  env.APP_PASSWORD = PASSWORD;
  await env.DB.prepare("UPDATE sessions SET expires_at = 1").run();
  assert.equal((await call("/api/year/2026", { cookie: b })).status, 401);
});

test("la sessione si rinnova con l'uso", async () => {
  const cookie = await signIn();
  assert.equal((await call("/api/year/2026", { cookie })).headers.get("Set-Cookie"), null);
  await env.DB.prepare("UPDATE sessions SET expires_at = expires_at - 20 * 86400").run();
  assert.ok((await call("/api/year/2026", { cookie })).headers.get("Set-Cookie").includes("Max-Age=7776000"));
});

test("le richieste da altri siti sono respinte", async () => {
  const cookie = await signIn();
  const entry = { date: "2026-01-02", score: 4 };
  assert.equal((await post("/api/entries", entry, { cookie, headers: { Origin: "https://altro.test" } })).status, 403);
  assert.equal((await call("/api/entries", { method: "POST", cookie, headers: { "Content-Type": "text/plain" } })).status, 415);
});

test("registra, rilegge e non sovrascrive", async () => {
  const cookie = await signIn();
  const created = await post("/api/entries", { date: "2026-06-15", score: null, is_special: true, note: "  Mare 🌊 " }, { cookie });
  assert.equal(created.status, 201);
  const entry = { date: "2026-06-15", score: null, note: "Mare 🌊", is_special: true, photo: false };
  assert.deepEqual(await created.json(), entry);
  assert.equal((await post("/api/entries", { date: "2026-06-15", score: 1 }, { cookie })).status, 409);
  assert.deepEqual(await (await call("/api/year/2026", { cookie })).json(), { year: 2026, entries: { "2026-06-15": entry } });
  assert.deepEqual((await (await call("/api/year/2025", { cookie })).json()).entries, {});
});

test("due salvataggi contemporanei ne creano uno solo", async () => {
  const cookie = await signIn();
  const all = await Promise.all([1, 2, 3].map((score) => post("/api/entries", { date: "2026-03-01", score }, { cookie })));
  assert.deepEqual(all.map((r) => r.status).sort(), [201, 409, 409]);
});

test("rifiuta i dati non validi", async () => {
  const cookie = await signIn();
  const date = "2026-01-02";
  for (const body of [
    {}, null, { date }, { date, score: 0 }, { date, score: 6 }, { date, score: 2.5 }, { date, score: "4" },
    { date: "2026-02-30", score: 3 }, { date: "ieri", score: 3 }, { date: "1899-12-31", score: 3 },
    { date, score: 3, note: 7 }, { date, is_special: "false" },
    { date, score: 3, photo: "ciao" }, { date, score: 3, photo: 7 }, { date, score: 3, photo: btoa("<svg onload=alert(1)>") },
    { date, score: 3, photo: "/9j/" + "A".repeat(1_000_000) },
  ]) assert.equal((await post("/api/entries", body, { cookie })).status, 400, JSON.stringify(body));
  assert.equal((await call("/api/year/1800", { cookie })).status, 404);
});

test("accetta l'oggi del fuso più avanti, non il futuro", async () => {
  const cookie = await signIn();
  assert.equal((await post("/api/entries", { date: utcDate(14), score: 5 }, { cookie })).status, 201);
  assert.equal((await post("/api/entries", { date: utcDate(48), score: 5 }, { cookie })).status, 400);
});

test("online si passa sempre a https, in locale no", async () => {
  const go = (url, init) => worker.fetch(new Request(url, init), env);
  const page = await go("http://daymark.test/login?x=1");
  assert.equal(page.status, 301);
  assert.equal(page.headers.get("Location"), "https://daymark.test/login?x=1");
  const post = await go("http://daymark.test/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: PASSWORD }) });
  assert.equal(post.status, 403);
  assert.equal(post.headers.get("Set-Cookie"), null);
  for (const host of ["localhost:8787", "127.0.0.1:8787", "192.168.1.20:8787"]) assert.equal((await go(`http://${host}/login`)).status, 200);
});

test("la foto si salva con la giornata e si vede solo dopo il login", async () => {
  const cookie = await signIn();
  const created = await post("/api/entries", { date: "2026-04-02", score: 5, photo: JPEG }, { cookie });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).photo, true);
  assert.equal((await call("/api/photo/2026-04-02")).status, 401);
  const res = await call("/api/photo/2026-04-02", { cookie });
  assert.equal(res.headers.get("Content-Type"), "image/jpeg");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(Buffer.from(await res.arrayBuffer()).toString("base64"), JPEG);
  const { entries } = await (await call("/api/year/2026", { cookie })).json();
  assert.equal(entries["2026-04-02"].photo, true);
  assert.equal((await call("/api/photo/2026-04-03", { cookie })).status, 404);
});

test("una giornata già registrata non cambia, nemmeno la foto", async () => {
  const cookie = await signIn();
  await post("/api/entries", { date: "2026-04-02", score: 5 }, { cookie });
  assert.equal((await post("/api/entries", { date: "2026-04-02", score: 1, photo: JPEG }, { cookie })).status, 409);
  assert.equal((await call("/api/photo/2026-04-02", { cookie })).status, 404);
});

test("eliminando una giornata se ne va anche la foto", async () => {
  const cookie = await signIn();
  await post("/api/entries", { date: "2026-04-02", score: 5, photo: JPEG }, { cookie });
  await env.DB.prepare("DELETE FROM day_entries").run();
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM photos").first()).n, 0);
});
