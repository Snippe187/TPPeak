// Anforderung 6: Geräteliste. Grundgerüst: Liste, Umbenennen, Kategorie, Regel speichern.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

// Muss zu usr/share/ucode/tppeak/validate.uc passen.
export const CATEGORIES = ['none', 'computer', 'phone', 'tv', 'console', 'iot', 'network', 'other'];
export const POLICIES = ['none', 'allow', 'block'];

const categoryLabels = {
  de: ['Keine', 'Computer', 'Handy/Tablet', 'TV/Streaming', 'Konsole', 'Smart Home', 'Netzwerk', 'Sonstiges'],
  en: ['None', 'Computer', 'Phone/tablet', 'TV/streaming', 'Console', 'Smart home', 'Network', 'Other'],
};
const withCategories = (lang, s) => ({ ...s, ...Object.fromEntries(CATEGORIES.map((c, i) => [`cat_${c}`, categoryLabels[lang][i]])) });

export default {
  id: 'devices', req: 6, group: 'network', status: 'basic',
  strings: {
    de: withCategories('de', {
      title: 'Geräte', name: 'Name', address: 'Adresse', status: 'Status', category: 'Kategorie', policy: 'Regel',
      online: 'online', offline: 'offline', save: 'Speichern', saved: 'Gespeichert.', refresh: 'Aktualisieren',
      search: 'Suchen …', empty: 'Keine Geräte gefunden.',
      policy_none: 'Keine', policy_allow: 'Whitelist', policy_block: 'Blacklist',
      not_enforced: 'Achtung: Whitelist/Blacklist wird bisher nur gespeichert und noch NICHT durchgesetzt.',
      history_planned: 'Nutzungsverlauf folgt.',
    }),
    en: withCategories('en', {
      title: 'Devices', name: 'Name', address: 'Address', status: 'Status', category: 'Category', policy: 'Rule',
      online: 'online', offline: 'offline', save: 'Save', saved: 'Saved.', refresh: 'Refresh',
      search: 'Search …', empty: 'No devices found.',
      policy_none: 'None', policy_allow: 'Whitelist', policy_block: 'Blacklist',
      not_enforced: 'Note: whitelist/blacklist is only stored so far and NOT yet enforced.',
      history_planned: 'Usage history to follow.',
    }),
  },
  async render(root, { api }) {
    const message = h('p', { class: 'hint', role: 'status' });
    const body = h('tbody');
    const select = (values, current, prefix, label) => h('select', { 'aria-label': t(label) },
      values.map((v) => h('option', { value: v, selected: v === current }, t(`devices.${prefix}${v}`))));

    const row = (d) => {
      const name = h('input', { value: d.alias, placeholder: d.hostname || '—', maxLength: 48, 'aria-label': t('devices.name') });
      const category = select(CATEGORIES, d.category, 'cat_', 'devices.category');
      const policy = select(POLICIES, d.policy, 'policy_', 'devices.policy');
      return h('tr', {},
        h('td', {}, name),
        h('td', {}, d.ip || '—', h('br'), h('span', { class: 'hint' }, d.mac)),
        h('td', {}, h('span', { class: 'badge' }, t(d.online ? 'devices.online' : 'devices.offline'))),
        h('td', {}, category),
        h('td', {}, policy),
        h('td', {}, h('button', {
          onclick: async () => {
            const change = { mac: d.mac, alias: name.value.trim(), category: category.value, policy: policy.value };
            try {
              await api.call('tppeak.devices', 'set', change);
              Object.assign(d, change);
              message.textContent = t('devices.saved');
            } catch (e) { message.textContent = errorText(e); }
          },
        }, t('devices.save'))));
    };

    let devices = [];
    const search = h('input', { type: 'search', placeholder: t('devices.search'), oninput: () => draw() });
    const draw = () => {
      const q = search.value.toLowerCase();
      const hits = devices.filter((d) => [d.alias, d.hostname, d.ip, d.mac].join(' ').toLowerCase().includes(q));
      body.replaceChildren(...(hits.length ? hits.map(row) : [h('tr', {}, h('td', { colSpan: 6 }, t('devices.empty')))]));
    };
    const load = async () => {
      devices = (await api.call('tppeak.devices', 'list')).devices ?? [];
      draw();
    };

    root.append(
      h('p', { class: 'tile warn' }, t('devices.not_enforced')),
      h('div', { class: 'row' }, search, h('button', {
        onclick: () => load().catch((e) => { message.textContent = errorText(e); }),
      }, t('devices.refresh'))),
      message,
      h('div', { class: 'tile table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['name', 'address', 'status', 'category', 'policy'].map((k) => h('th', {}, t(`devices.${k}`))), h('th'))),
        body)),
      h('p', { class: 'hint' }, t('devices.history_planned')));
    await load();
  },
};
