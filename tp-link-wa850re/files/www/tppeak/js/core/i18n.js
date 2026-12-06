// Kleine i18n-Schicht ohne Abhängigkeiten. Jedes Modul bringt seine Texte selbst mit.
export const LANGS = ['de', 'en'];
const tables = { de: {}, en: {} };
let lang = 'de';

export function register(namespace, strings) {
  for (const l of LANGS)
    for (const [key, text] of Object.entries(strings[l] ?? {})) tables[l][`${namespace}.${key}`] = text;
}

export function t(key, vars = {}) {
  const text = tables[lang][key] ?? tables.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name) => vars[name] ?? m);
}

export const getLang = () => lang;

export function setLang(next) {
  if (!LANGS.includes(next)) return;
  lang = next;
  try { localStorage.setItem('tppeak.lang', next); } catch { /* privates Fenster */ }
}

export function initLang() {
  let stored = null;
  try { stored = localStorage.getItem('tppeak.lang'); } catch { /* egal */ }
  setLang(stored ?? (globalThis.navigator?.language?.startsWith('de') === false ? 'en' : 'de'));
}
