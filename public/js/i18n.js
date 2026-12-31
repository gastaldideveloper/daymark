import { LOCALES } from "./locales.js";

const STORAGE_KEY = "daymark-lang";
const RTL = new Set(["ar", "he", "fa"]);

/** Trova la lingua disponibile più vicina a quelle richieste; altrimenti l'inglese. */
export function matchLanguage(wanted) {
  for (const tag of wanted) {
    if (!tag) continue;
    if (LOCALES[tag]) return tag;
    let locale;
    try { locale = new Intl.Locale(tag).maximize(); } catch { continue; }
    if (locale.language === "zh") return locale.script === "Hant" ? "zh-Hant" : "zh-Hans";
    const base = { no: "nb", nn: "nb", iw: "he", in: "id" }[locale.language] || locale.language;
    if (LOCALES[base]) return base;
  }
  return "en";
}

function saved() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

let lang = "en";
export const language = () => lang;
export const isRtl = () => RTL.has(lang);

export const t = (key, values = {}) => LOCALES[lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);

// Calendario gregoriano e cifre latine ovunque: griglia e anno restano coerenti in ogni lingua.
const tag = (code) => `${code}-u-ca-gregory-nu-latn`;
export const formatDate = (date, options) => new Intl.DateTimeFormat(tag(lang), options).format(date);
export const formatNumber = (n, digits = 0) =>
  new Intl.NumberFormat(tag(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);

/** Mese abbreviato per la griglia. In vietnamita il browser dà "Tháng 1", troppo lungo per il telefono. */
export const monthLabel = (date) =>
  lang === "vi" ? `Thg ${date.getMonth() + 1}` : formatDate(date, { month: "short" }).replace(/\.$/, "");

/** Applica i testi: data-t riempie il contenuto, data-t-<attributo> l'attributo. */
function apply() {
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl() ? "rtl" : "ltr";
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll("[data-t-label]")) el.setAttribute("aria-label", t(el.dataset.tLabel));
  for (const el of document.querySelectorAll("[data-t-placeholder]")) el.placeholder = t(el.dataset.tPlaceholder);
}

/** Prepara il selettore e richiama onChange a ogni cambio di lingua. */
export function setupLanguage(onChange = () => {}) {
  lang = matchLanguage([saved(), ...(navigator.languages || [navigator.language])]);
  const select = document.getElementById("lang");
  const code = document.getElementById("lang-code");
  for (const [value, { name }] of Object.entries(LOCALES)) select.add(new Option(name, value));
  const sync = () => {
    select.value = lang;
    code.textContent = { "zh-Hans": "简", "zh-Hant": "繁" }[lang] || lang.toUpperCase();
    apply();
  };
  sync();
  select.addEventListener("change", () => {
    lang = select.value;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* resta valida per questa visita */ }
    sync();
    onChange();
  });
}
