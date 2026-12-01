// Anforderung 6: Geräteliste mit Name, Kategorie, Blacklist/Whitelist und Anwesenheitsverlauf.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { timeline } from '../../core/presence.js';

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
      online: 'online', offline: 'offline', link_2g: '2,4 GHz', link_5g: '5 GHz',
      save: 'Speichern', saved: 'Gespeichert.', saved_reload: 'Gespeichert. WLAN und Firewall werden neu geladen.',
      refresh: 'Aktualisieren', search: 'Suchen …', empty: 'Keine Geräte gefunden.',
      policy_none: 'Keine', policy_allow: 'Whitelist', policy_block: 'Blacklist (sperren)',
      confirm_block: '„{device}“ sperren? Ist das das Gerät, mit dem du gerade arbeitest, verlierst du die Verbindung. Das WLAN wird kurz neu geladen.',
      allow_title: 'Nur Whitelist ins WLAN', allow_state_on: 'an', allow_state_off: 'aus',
      allow_desc: 'Nur Geräte auf der Whitelist dürfen ins Haupt-WLAN. Das Gastnetz und Kabelgeräte sind nicht betroffen.',
      allow_turn_on: 'Einschalten', allow_turn_off: 'Ausschalten',
      allow_confirm: 'Ab jetzt dürfen nur die {count} Whitelist-Geräte ins Haupt-WLAN. Steht dein eigenes Gerät nicht darauf, wird es getrennt. Dann hilft nur noch ein Kabel. Einschalten?',
      allow_empty: 'Setze zuerst mindestens ein Gerät auf die Whitelist.',
      last_allowed: 'Abgelehnt: Solange „Nur Whitelist“ an ist, muss mindestens ein Gerät auf der Whitelist bleiben.',
      limits_router: 'Blacklist: kein WLAN und kein Internet. Schon bestehende Verbindungen über Kabel können noch kurz weiterlaufen. Wer seine MAC-Adresse ändert (viele Handys tun das je Netz), umgeht die Listen.',
      limits_ap: 'Access-Point-Modus: Die Blacklist sperrt nur das WLAN. Kabelgeräte lassen sich so nicht sperren. Wer seine MAC-Adresse ändert (viele Handys tun das je Netz), umgeht die Listen.',
      history: 'Verlauf', history_title: 'Anwesenheit in den letzten 24 Stunden', history_none: 'Noch nichts erfasst.',
      history_first: 'Erstmals gesehen: {date}', history_note: 'Erfasst etwa alle 5 Minuten, nur im Arbeitsspeicher (nach einem Neustart leer). Keine Datenmengen und keine besuchten Seiten.',
      history_ago: 'vor 24 h', history_now: 'jetzt',
    }),
    en: withCategories('en', {
      title: 'Devices', name: 'Name', address: 'Address', status: 'Status', category: 'Category', policy: 'Rule',
      online: 'online', offline: 'offline', link_2g: '2.4 GHz', link_5g: '5 GHz',
      save: 'Save', saved: 'Saved.', saved_reload: 'Saved. Wi-Fi and firewall are reloading.',
      refresh: 'Refresh', search: 'Search …', empty: 'No devices found.',
      policy_none: 'None', policy_allow: 'Whitelist', policy_block: 'Blacklist (block)',
      confirm_block: 'Block “{device}”? If this is the device you are using right now, you will lose the connection. Wi-Fi reloads briefly.',
      allow_title: 'Whitelist-only Wi-Fi', allow_state_on: 'on', allow_state_off: 'off',
      allow_desc: 'Only whitelisted devices may join the main Wi-Fi. Guest network and wired devices are not affected.',
      allow_turn_on: 'Turn on', allow_turn_off: 'Turn off',
      allow_confirm: 'From now on only the {count} whitelisted devices may join the main Wi-Fi. If your own device is not listed it gets disconnected and only a cable helps. Turn on?',
      allow_empty: 'Add at least one device to the whitelist first.',
      last_allowed: 'Rejected: while whitelist-only is on, at least one device must stay whitelisted.',
      limits_router: 'Blacklist: no Wi-Fi and no internet. Existing wired connections may continue briefly. Changing the MAC address (many phones do per network) bypasses the lists.',
      limits_ap: 'Access point mode: the blacklist only blocks Wi-Fi. Wired devices cannot be blocked this way. Changing the MAC address (many phones do per network) bypasses the lists.',
      history: 'History', history_title: 'Presence during the last 24 hours', history_none: 'Nothing recorded yet.',
      history_first: 'First seen: {date}', history_note: 'Recorded about every 5 minutes, in memory only (empty after reboot). No traffic volumes and no visited sites.',
      history_ago: '24 h ago', history_now: 'now',
    }),
  },
  async render(root, { api }) {
    const message = h('p', { class: 'hint', role: 'status' });
    const body = h('tbody');
    const limits = h('p', { class: 'tile warn' });
    const allowBadge = h('span', { class: 'badge' });
    const allowButton = h('button');
    let devices = [];
    let allowOnly = false;

    const fail = (e) => {
      message.textContent = ['allow_empty', 'last_allowed'].includes(e.code) ? t(`devices.${e.code}`) : errorText(e);
    };
    const select = (values, current, prefix, label) => h('select', { 'aria-label': t(label) },
      values.map((v) => h('option', { value: v, selected: v === current }, t(`devices.${prefix}${v}`))));
    const label = (d) => d.alias || d.hostname || d.mac;

    const drawAllow = () => {
      allowBadge.textContent = t(allowOnly ? 'devices.allow_state_on' : 'devices.allow_state_off');
      allowButton.textContent = t(allowOnly ? 'devices.allow_turn_off' : 'devices.allow_turn_on');
    };
    allowButton.addEventListener('click', async () => {
      const count = devices.filter((d) => d.policy === 'allow').length;
      if (!allowOnly) {
        if (!count) { message.textContent = t('devices.allow_empty'); return; }
        if (!confirm(t('devices.allow_confirm', { count }))) return;
      }
      try {
        await api.call('tppeak.devices', 'set_allowlist', { enabled: !allowOnly });
        allowOnly = !allowOnly;
        message.textContent = t('devices.saved_reload');
        drawAllow();
      } catch (e) { fail(e); }
    });

    const historyRow = (d, data) => {
      const bar = timeline(data.periods, data.now);
      const clock = (s) => new Date(s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return h('tr', { class: 'history-row' }, h('td', { colSpan: 6 },
        h('strong', {}, `${label(d)}: ${t('devices.history_title')}`),
        bar.length === 0 ? h('p', {}, t('devices.history_none')) : [
          h('div', { class: 'presence', role: 'img', 'aria-label': t('devices.history_title') },
            bar.map((p) => h('span', { style: `left:${p.left}%;width:${p.width}%`, title: `${clock(p.start)} – ${clock(p.end)}` }))),
          h('div', { class: 'presence-axis' }, h('span', {}, t('devices.history_ago')), h('span', {}, t('devices.history_now'))),
          h('ul', {}, [...bar].reverse().slice(0, 8).map((p) => h('li', {}, `${clock(p.start)} – ${clock(p.end)}`))),
        ],
        data.first > 0 && h('p', { class: 'hint' }, t('devices.history_first', { date: new Date(data.first * 1000).toLocaleString() })),
        h('p', { class: 'hint' }, t('devices.history_note'))));
    };

    const row = (d) => {
      const name = h('input', { value: d.alias, placeholder: d.hostname || '—', maxLength: 48, 'aria-label': t('devices.name') });
      const category = select(CATEGORIES, d.category, 'cat_', 'devices.category');
      const policy = select(POLICIES, d.policy, 'policy_', 'devices.policy');
      let details = null;
      const tr = h('tr', {},
        h('td', {}, name),
        h('td', {}, d.ip || '—', h('br'), h('span', { class: 'hint' }, d.mac)),
        h('td', {}, h('span', { class: 'badge' }, t(d.online ? 'devices.online' : 'devices.offline')),
          d.link && [h('br'), h('span', { class: 'hint' }, t(`devices.link_${d.link}`))]),
        h('td', {}, category),
        h('td', {}, policy),
        h('td', {}, h('div', { class: 'row nowrap' }, h('button', {
          onclick: async () => {
            const change = { mac: d.mac, alias: name.value.trim(), category: category.value, policy: policy.value };
            const reload = change.policy !== d.policy;
            if (reload && change.policy === 'block' && !confirm(t('devices.confirm_block', { device: change.alias || label(d) }))) return;
            try {
              await api.call('tppeak.devices', 'set', change);
              Object.assign(d, change);
              message.textContent = t(reload ? 'devices.saved_reload' : 'devices.saved');
            } catch (e) { fail(e); policy.value = d.policy; }
          },
        }, t('devices.save')), h('button', {
          'aria-expanded': 'false',
          onclick: async (e) => {
            const button = e.currentTarget;
            if (details) { details.remove(); details = null; button.setAttribute('aria-expanded', 'false'); return; }
            try {
              const data = await api.call('tppeak.devices', 'history', { mac: d.mac });
              details?.remove();
              details = historyRow(d, data);
              tr.after(details);
              button.setAttribute('aria-expanded', 'true');
            } catch (err) { fail(err); }
          },
        }, t('devices.history')))));
      return tr;
    };

    const search = h('input', { type: 'search', placeholder: t('devices.search'), oninput: () => draw() });
    const draw = () => {
      const q = search.value.toLowerCase();
      const hits = devices.filter((d) => [d.alias, d.hostname, d.ip, d.mac].join(' ').toLowerCase().includes(q));
      body.replaceChildren(...(hits.length ? hits.map(row) : [h('tr', {}, h('td', { colSpan: 6 }, t('devices.empty')))]));
    };
    const load = async () => {
      const data = await api.call('tppeak.devices', 'list');
      devices = (data.devices ?? []).sort((a, b) => Number(b.online) - Number(a.online) || label(a).localeCompare(label(b)));
      allowOnly = !!data.allowlist_only;
      limits.textContent = t(data.mode === 'router' ? 'devices.limits_router' : 'devices.limits_ap');
      drawAllow();
      draw();
    };

    root.append(
      limits,
      h('section', { class: 'tile' }, h('div', { class: 'row' }, h('strong', {}, t('devices.allow_title')), allowBadge, allowButton),
        h('p', { class: 'hint' }, t('devices.allow_desc'))),
      h('div', { class: 'row' }, search, h('button', {
        onclick: () => load().catch(fail),
      }, t('devices.refresh'))),
      message,
      h('div', { class: 'tile table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['name', 'address', 'status', 'category', 'policy'].map((k) => h('th', {}, t(`devices.${k}`))), h('th'))),
        body)));
    await load();
  },
};
