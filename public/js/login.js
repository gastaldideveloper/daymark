import { api } from "./api.js";
import { setupLanguage, t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const form = $("form");
const input = $("password");
const button = $("enter");
const errorEl = $("error");

const MESSAGES = { 401: "wrong", 429: "wait", 503: "unconfigured" };
setupLanguage(() => { errorEl.textContent = ""; });

$("reveal").addEventListener("click", (e) => {
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  e.target.dataset.t = visible ? "hide" : "show";
  e.target.textContent = t(e.target.dataset.t);
  input.focus();
});

input.addEventListener("input", () => { errorEl.textContent = ""; });
form.addEventListener("animationend", (e) => { if (e.animationName === "shake") form.classList.remove("wrong"); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  errorEl.textContent = "";
  try {
    await api("/api/login", { password: input.value });
    document.querySelector(".gate").classList.add("leaving");
    setTimeout(() => location.replace("/"), 260);
  } catch (error) {
    errorEl.textContent = t(error.status ? MESSAGES[error.status] || "failed" : "offline", { n: error.retryMinutes });
    form.classList.add("wrong");
    button.disabled = false;
    input.select();
  }
});
