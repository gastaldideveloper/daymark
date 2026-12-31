import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { matchLanguage } from "../public/js/i18n.js";
import { KEYS, LOCALES, TABLE } from "../public/js/locales.js";

test("ogni lingua ha tutti i testi e i segnaposto", () => {
  for (const [code, texts] of Object.entries(TABLE)) {
    assert.equal(texts.length, KEYS.length, code);
    assert.ok(texts.every((s) => s.trim()), code);
    assert.ok(LOCALES[code].wait.includes("{n}"), code);
    assert.deepEqual(Intl.DateTimeFormat.supportedLocalesOf(code), [code]);
  }
});

test("i testi usati nelle pagine esistono", async () => {
  for (const file of ["index.html", "login.html"]) {
    const html = await readFile(new URL(`../public/${file}`, import.meta.url), "utf8");
    for (const [, key] of html.matchAll(/data-t(?:-\w+)?="(\w+)"/g)) assert.ok(KEYS.includes(key), key);
  }
});

test("sceglie la lingua più vicina", () => {
  for (const [wanted, expected] of [
    [["it-IT"], "it"], [["pt-PT"], "pt"], [["zh-TW"], "zh-Hant"], [["zh-CN"], "zh-Hans"], [["no"], "nb"],
    [["xx", "de-AT"], "de"], [[null, "fr-CA"], "fr"], [["non valida!"], "en"], [["mi"], "en"], [[], "en"],
  ]) assert.equal(matchLanguage(wanted), expected, String(wanted));
});
