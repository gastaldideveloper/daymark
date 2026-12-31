import { clearAttempts, clientKey, createSession, endSession, getSession, isConfigured, passwordMatches, registerAttempt } from "./auth.js";
import { handleDev, isDev } from "./dev.js";
import { createEntry, getYear } from "./entries.js";
import { fail, json, secure } from "./http.js";
import { getPhoto } from "./photos.js";

export default {
  async fetch(request, env) {
    try {
      return secure(await route(request, env));
    } catch (error) {
      console.error(error);
      return secure(fail("server_error", 500));
    }
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });

  // La password non deve mai viaggiare in chiaro. In locale (localhost o indirizzo IP) https non c'è.
  const isLocal = url.hostname === "localhost" || /^[\d.]+$/.test(url.hostname);
  if (url.protocol === "http:" && !isLocal) {
    if (request.method !== "GET" && request.method !== "HEAD") return fail("https_required", 403);
    url.protocol = "https:";
    return new Response(null, { status: 301, headers: { Location: url.href } });
  }

  if (path === "/index.html") return redirect("/");
  if (path === "/login.html") return redirect("/login");

  const isApi = path.startsWith("/api/");
  if (isApi && request.method !== "GET") {
    // Solo la nostra pagina può inviare dati: blocca le richieste da altri siti.
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return fail("bad_origin", 403);
    if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return fail("bad_content_type", 415);
  }

  if (path === "/api/login" && request.method === "POST") return login(request, env);

  const dev = isDev(url, env);
  const session = dev ? { id: "dev" } : isConfigured(env) ? await getSession(request, env) : null;
  const response = await handle({ request, env, url, path, session, redirect, dev });
  if (!session?.setCookie || response.headers.has("Set-Cookie")) return response;
  const renewed = new Response(response.body, response);
  renewed.headers.set("Set-Cookie", session.setCookie);
  return renewed;
}

async function handle({ request, env, url, path, session, redirect, dev }) {
  const page = (name) => env.ASSETS.fetch(new Request(new URL(name, url.origin), { headers: request.headers }));

  if (path === "/login") return session && !dev ? redirect("/") : page("/login");
  if (path === "/") return session ? page("/") : redirect("/login");

  if (!session) return fail("unauthorized", 401);

  if (dev && path.startsWith("/api/dev/") && request.method === "POST") return handleDev(path, request, env);

  if (path === "/api/logout" && request.method === "POST") {
    return json({ ok: true }, 200, { "Set-Cookie": await endSession(request, env, session) });
  }
  const year = path.match(/^\/api\/year\/(\d{4})$/);
  if (year && request.method === "GET") return getYear(env, Number(year[1]), dev ? { dev: true } : {});
  const photo = path.match(/^\/api\/photo\/(\d{4}-\d{2}-\d{2})$/);
  if (photo && request.method === "GET") return getPhoto(env, photo[1]);
  if (path === "/api/entries" && request.method === "POST") return createEntry(request, env);
  return fail("not_found", 404);
}

async function login(request, env) {
  if (!isConfigured(env)) return fail("password_not_configured", 503);
  const key = clientKey(request);
  const wait = await registerAttempt(env, key);
  if (wait > 0) {
    return fail("too_many_attempts", 429, { "Retry-After": String(wait) });
  }
  const { password } = (await request.json().catch(() => null)) || {};
  if (typeof password !== "string" || !(await passwordMatches(password, env.APP_PASSWORD))) {
    return fail("wrong_password", 401);
  }
  const [setCookie] = await Promise.all([createSession(request, env), clearAttempts(env, key)]);
  return json({ ok: true }, 200, { "Set-Cookie": setCookie });
}
