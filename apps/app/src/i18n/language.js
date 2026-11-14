import { STRINGS, NOTE_TRANSLATIONS } from "./strings.js";

const LANGUAGE_KEY = "detrio-app-language";
const CZECH_SPEAKING_TIME_ZONES = new Set(["Europe/Prague", "Europe/Bratislava"]);
const CZECH_LANGUAGE_PREFIXES = new Set(["cs", "sk"]);
const NOTE_SUFFIXES = {
  " · built-in model (GPU)": "note.builtInModelGpu",
  " · built-in model": "note.builtInModel",
  " · on this device": "note.onThisDevice",
};

export const APP_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "cs", name: "Čeština" },
];

const isSupported = (code) => APP_LANGUAGES.some((language) => language.code === code);

function languageFromTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return CZECH_SPEAKING_TIME_ZONES.has(zone) ? "cs" : null;
  } catch (error) {
    return null;
  }
}

function languageFromBrowser() {
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language || "en"];
  for (const tag of tags) {
    const prefix = String(tag).toLowerCase().split("-")[0];
    if (CZECH_LANGUAGE_PREFIXES.has(prefix)) return "cs";
    if (isSupported(prefix)) return prefix;
  }
  return null;
}

export function detectLanguage() {
  return languageFromTimeZone() || languageFromBrowser() || "en";
}

function loadSavedLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return isSupported(saved) ? saved : null;
  } catch (error) {
    return null;
  }
}

const state = { language: loadSavedLanguage() || detectLanguage() };
const listeners = new Set();

export const currentLanguage = () => state.language;

export const hasChosenLanguage = () => Boolean(loadSavedLanguage());

export function t(key, params = {}) {
  const text = STRINGS[state.language]?.[key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}

export function localize(value) {
  if (value == null || typeof value === "string") return value;
  return value[state.language] ?? value.en ?? "";
}

export function translateNote(note) {
  if (!note || state.language === "en") return note;
  const table = NOTE_TRANSLATIONS[state.language] || {};
  const suffixKey = Object.keys(NOTE_SUFFIXES).find((suffix) => note.endsWith(suffix));
  const base = suffixKey ? note.slice(0, -suffixKey.length) : note;
  const paused = base.match(/^Subtitles paused \((.+)\)\. Retrying…$/);
  const translated = paused ? t("note.pausedWith", { reason: paused[1] }) : table[base] ?? base;
  return suffixKey ? `${translated}${t(NOTE_SUFFIXES[suffixKey])}` : translated;
}

export function applyPageTranslations(root = document) {
  document.documentElement.lang = state.language;
  for (const element of root.querySelectorAll("[data-i18n]")) element.textContent = t(element.dataset.i18n);
  for (const element of root.querySelectorAll("[data-i18n-html]")) element.innerHTML = t(element.dataset.i18nHtml);
  for (const element of root.querySelectorAll("[data-i18n-title]")) element.title = t(element.dataset.i18nTitle);
  for (const element of root.querySelectorAll("[data-i18n-aria]")) element.setAttribute("aria-label", t(element.dataset.i18nAria));
  for (const button of root.querySelectorAll("[data-app-language]")) button.classList.toggle("on", button.dataset.appLanguage === state.language);
}

export function setLanguage(code) {
  if (!isSupported(code) || code === state.language) return;
  state.language = code;
  try {
    localStorage.setItem(LANGUAGE_KEY, code);
  } catch (error) {
    state.notSaved = true;
  }
  applyPageTranslations();
  for (const listener of listeners) listener(code);
}

export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function connectLanguageButtons() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-app-language]");
    if (button) setLanguage(button.dataset.appLanguage);
  });
}
