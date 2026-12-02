import { h } from './core/dom.js';
import { t, register, initLang, getLang, setLang, LANGS } from './core/i18n.js';
import * as api from './core/api.js';
import { errorText } from './core/errors.js';
import core from './i18n/core.js';
import modules from './modules/registry.js';
import wizard from './setup/wizard.js';
import windows from './i18n/windows.js';

// In der Android-App (Benutzerkennung enthält TPPeakApp) übernimmt deren untere Leiste die Navigation.
if (/TPPeakApp/.test(navigator.userAgent)) document.documentElement.classList.add('in-app');

register('core', core);
register('setup', wizard.strings);
register('windows', windows);
for (const m of modules) register(m.id, m.strings);
initLang();

// 'overview' (Startseite) steht bewusst nicht in der Seitenleiste: erreichbar nur über das Logo.
const GROUPS = ['network', 'protect', 'tools', 'tppeak'];
const app = document.getElementById('app');
let info = null;
let renderRun = 0;
let cleanup = null;
// Hinweise in der Kopfzeile (Sicherheit, Updates). Werte bleiben zwischen den Seiten erhalten.
const notices = { security: null, update: null };

function noticeLinks() {
  const links = [];
  if (notices.security) {
    const { unknown, failed } = notices.security;
    const parts = [];
    if (unknown) parts.push(t('security.notice_unknown', { n: unknown }));
    if (failed) parts.push(t('security.notice_failed', { n: failed }));
    links.push(h('a', { class: 'notice', href: '#/security', title: parts.join(' · ') }, parts.join(' · ')));
  }
  if (notices.update) {
    const text = t('update.notice', { version: notices.update });
    links.push(h('a', { class: 'notice', href: '#/update', title: text }, text));
  }
  return links;
}

async function pollNotices() {
  if (!api.isLoggedIn() || document.hidden) return;
  try {
    const s = await api.call('tppeak.security', 'get');
    notices.security = s.alert
      ? { unknown: s.unknown.length, failed: s.failed.supported && s.failed.count >= s.threshold ? s.failed.count : 0 }
      : null;
  } catch (e) {
    if (e.code === 'auth') notices.security = notices.update = null;
    return;
  }
  // Nur das Ergebnis der letzten Prüfung lesen; die Anfrage ins Netz stellt das Gerät selbst (cron, nur wenn eingeschaltet)
  try {
    const u = await api.call('tppeak.update', 'get');
    notices.update = u.state === 'available' ? u.latest : null;
  } catch { /* Hinweis bleibt, wie er war */ }
  document.getElementById('header-notices')?.replaceChildren(...noticeLinks());
}

function header(...extra) {
  return h('header', {},
    h('a', { href: '#/home', class: 'home-link', title: t('home.title') },
      h('img', { src: 'img/logo.svg', alt: '' }),
      h('span', { class: 'brand' }, 'TPPeak')),
    h('span', { id: 'header-notices' }, noticeLinks()),
    h('select', {
      'aria-label': t('core.language'),
      onchange: (e) => { setLang(e.target.value); render(); },
    }, LANGS.map((l) => h('option', { value: l, selected: l === getLang() }, l.toUpperCase()))),
    extra);
}

function loginView() {
  const password = h('input', { type: 'password', autocomplete: 'current-password' });
  const error = h('p', { class: 'error', role: 'alert' });
  return h('form', {
    class: 'narrow',
    onsubmit: async (e) => {
      e.preventDefault();
      try { await api.login(password.value); render(); } catch (err) { error.textContent = errorText(err); }
    },
  }, h('div', { class: 'tile' },
    h('label', {}, t('core.password'), password),
    h('button', { class: 'primary' }, t('core.login')), error));
}

async function render() {
  const run = ++renderRun;
  cleanup?.();
  cleanup = null;
  document.documentElement.lang = getLang();
  try {
    info ??= await api.call('tppeak', 'info');
  } catch (e) {
    app.replaceChildren(header(), h('p', { class: 'narrow error' }, errorText(e)));
    return;
  }
  if (run !== renderRun) return;

  if (!info.configured) {
    const root = h('main', { class: 'narrow' });
    app.replaceChildren(header(), root);
    wizard.render(root, { api, onDone: () => { info = null; } });
    return;
  }
  if (!api.isLoggedIn()) {
    app.replaceChildren(header(), loginView());
    return;
  }

  const current = modules.find((m) => m.id === location.hash.slice(2)) ?? modules[0];
  const nav = h('nav', {}, GROUPS.map((g) => [
    h('h2', {}, t(`core.group_${g}`)),
    modules.filter((m) => m.group === g).map((m) => h('a', {
      href: `#/${m.id}`, 'aria-current': m === current ? 'page' : null,
    }, t(`${m.id}.title`), m.status !== 'ready' && h('span', { class: 'badge' }, t(`core.${m.status}`)))),
  ]));
  const body = h('div');
  const main = h('main', {}, h('h1', {}, t(`${current.id}.title`)), body);
  app.replaceChildren(
    header(h('button', { onclick: () => { api.logout(); render(); } }, t('core.logout'))),
    h('div', { class: 'layout' }, nav, main));
  // Handy: die Leiste so schieben, dass die aktuelle Seite sichtbar ist
  nav.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });

  try {
    const done = await current.render(body, { api, info });
    if (run === renderRun) cleanup = typeof done === 'function' ? done : null;
    else done?.();
    pollNotices();
  } catch (e) {
    if (run !== renderRun) return;
    if (e.code === 'auth') { api.logout(); render(); return; }
    body.replaceChildren(h('p', { class: 'error' }, errorText(e)));
  }
}

addEventListener('hashchange', render);
setInterval(pollNotices, 60000);
render().then(pollNotices);
