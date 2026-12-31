import assert from "node:assert/strict";
import { test } from "node:test";
import { isDev } from "../src/dev.js";
import worker from "../src/index.js";

test("la versione di prova esiste solo in locale e solo se richiesta", () => {
  const on = { DEV_MODE: "1" };
  assert.equal(isDev(new URL("http://localhost:8788/"), on), true);
  assert.equal(isDev(new URL("http://localhost:8788/"), {}), false);
  for (const host of ["daymark.example.workers.dev", "localhost.example.com", "example.com"]) assert.equal(isDev(new URL(`https://${host}/`), on), false);
});

test("online, anche con DEV_MODE impostata, serve il login", async () => {
  const env = { DEV_MODE: "1", APP_PASSWORD: "una-password-di-prova" };
  for (const path of ["save", "delete", "year"]) {
    const res = await worker.fetch(new Request(`https://daymark.test/api/dev/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }), env);
    assert.equal(res.status, 401);
  }
});
