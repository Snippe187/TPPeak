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
      filter_all: 'Alle', filter_online: 'Online', filter_allow: 'Whitelist', filter_block: 'Blacklist',
      group_online: 'Online', group_offline: 'Offline', unnamed: 'Unbenanntes Gerät', edit: 'Bearbeiten',
      tag_allow: 'Whitelist', tag_block: 'gesperrt', hints: 'Hinweise zu den Sperren',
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
      filter_all: 'All', filter_online: 'Online', filter_allow: 'Whitelist', filter_block: 'Blacklist',
      group_online: 'Online', group_offline: 'Offline', unnamed: 'Unnamed device', edit: 'Edit',
      tag_allow: 'whitelist', tag_block: 'blocked', hints: 'Notes on blocking',
    }),
  },
  async render(root, { api }) {
    const message = h('p', { class: 'hint', role: 'status' });
    const list = h('div');
    const limits = h('p', { class: 'hint' });
    const allowBadge = h('span', { class: 'badge' });
    const allowButton = h('button');
    const open = new Set();
    let devices = [];
    let allowOnly = false;
    let filter = 'all';

    const fail = (e) => {
      message.textContent = ['allow_empty', 'last_allowed'].includes(e.code) ? t(`devices.${e.code}`) : errorText(e);
    };
    const select = (values, current, prefix) => h('select', {},
      values.map((v) => h('option', { value: v, selected: v === current }, t(`devices.${prefix}${v}`))));
    const label = (d) => d.alias || d.hostname || t('devices.unnamed');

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

    const presence = (data) => {
      const bar = timeline(data.periods, data.now);
      const clock = (s) => new Date(s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return [
        h('strong', {}, t('devices.history_title')),
        bar.length === 0 ? h('p', {}, t('devices.history_none')) : [
          h('div', { class: 'presence', role: 'img', 'aria-label': t('devices.history_title') },
            bar.map((p) => h('span', { style: `left:${p.left}%;width:${p.width}%`, title: `${clock(p.start)} – ${clock(p.end)}` }))),
          h('div', { class: 'presence-axis' }, h('span', {}, t('devices.history_ago')), h('span', {}, t('devices.history_now'))),
          h('p', { class: 'hint' }, [...bar].reverse().slice(0, 6).map((p) => `${clock(p.start)} – ${clock(p.end)}`).join('  ·  ')),
        ],
        data.first > 0 && h('p', { class: 'hint' }, t('devices.history_first', { date: new Date(data.first * 1000).toLocaleString() })),
        h('p', { class: 'hint' }, t('devices.history_note')),
      ].flat(2).filter(Boolean);
    };

    const editor = (d) => {
      const name = h('input', { value: d.alias, placeholder: d.hostname || '', maxLength: 48 });
      const category = select(CATEGORIES, d.category, 'cat_');
      const policy = select(POLICIES, d.policy, 'policy_');
      const history = h('div', { class: 'device-history' }, t('core.loading'));
      api.call('tppeak.devices', 'history', { mac: d.mac })
        .then((data) => history.replaceChildren(...presence(data)))
        .catch((e) => { history.textContent = errorText(e); });

      return h('form', {
        class: 'device-edit',
        onsubmit: async (event) => {
          event.preventDefault();
          const change = { mac: d.mac, alias: name.value.trim(), category: category.value, policy: policy.value };
          const reload = change.policy !== d.policy;
          if (reload && change.policy === 'block' && !confirm(t('devices.confirm_block', { device: change.alias || label(d) }))) return;
          try {
            await api.call('tppeak.devices', 'set', change);
            Object.assign(d, change);
            message.textContent = t(reload ? 'devices.saved_reload' : 'devices.saved');
            draw();
          } catch (e) { fail(e); policy.value = d.policy; }
        },
      },
      h('div', { class: 'device-fields' },
        h('label', {}, t('devices.name'), name),
        h('label', {}, t('devices.category'), category),
        h('label', {}, t('devices.policy'), policy),
        h('button', { class: 'primary' }, t('devices.save'))),
      history);
    };

    const card = (d) => {
      const body = h('div');
      const head = h('button', {
        type: 'button', class: 'device-head', 'aria-expanded': String(open.has(d.mac)),
        onclick: () => {
          const show = !open.has(d.mac);
          open[show ? 'add' : 'delete'](d.mac);
          head.setAttribute('aria-expanded', String(show));
          body.replaceChildren(...(show ? [editor(d)] : []));
        },
      },
      h('span', { class: `dot${d.online ? ' online' : ''}`, title: t(d.online ? 'devices.online' : 'devices.offline') }),
      h('span', { class: 'device-main' }, h('strong', {}, label(d)),
        h('span', { class: 'hint' }, [d.ip, d.mac].filter(Boolean).join('  ·  '))),
      h('span', { class: 'device-tags' },
        d.link && h('span', { class: 'badge' }, t(`devices.link_${d.link}`)),
        d.category !== 'none' && h('span', { class: 'badge' }, t(`devices.cat_${d.category}`)),
        d.policy !== 'none' && h('span', { class: `badge tag-${d.policy}` }, t(`devices.tag_${d.policy}`))),
      h('span', { class: 'device-more' }, t('devices.edit')));
      if (open.has(d.mac)) body.append(editor(d));
      return h('article', { class: 'device' }, head, body);
    };

    const matches = {
      all: () => true, online: (d) => d.online, allow: (d) => d.policy === 'allow', block: (d) => d.policy === 'block',
    };
    const chips = h('div', { class: 'row', role: 'group' });
    const search = h('input', { type: 'search', placeholder: t('devices.search'), oninput: () => draw() });
    const draw = () => {
      chips.replaceChildren(...Object.keys(matches).map((key) => h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(filter === key),
        onclick: () => { filter = key; draw(); },
      }, `${t(`devices.filter_${key}`)} ${devices.filter(matches[key]).length}`)));
      const q = search.value.toLowerCase();
      const hits = devices.filter((d) => matches[filter](d)
        && [label(d), d.hostname, d.ip, d.mac].join(' ').toLowerCase().includes(q));
      const groups = [['group_online', hits.filter((d) => d.online)], ['group_offline', hits.filter((d) => !d.online)]];
      list.replaceChildren(...(hits.length
        ? groups.filter(([, items]) => items.length).flatMap(([title, items]) =>
          [h('h3', { class: 'section-title' }, t(`devices.${title}`)), ...items.map(card)])
        : [h('p', {}, t('devices.empty'))]));
    };
    const load = async () => {
      const data = await api.call('tppeak.devices', 'list');
      devices = (data.devices ?? []).sort((a, b) => label(a).localeCompare(label(b)));
      allowOnly = !!data.allowlist_only;
      limits.textContent = t(data.mode === 'router' ? 'devices.limits_router' : 'devices.limits_ap');
      drawAllow();
      draw();
    };

    root.append(h('div', { class: 'devices' },
      h('div', { class: 'row device-toolbar' }, chips, search,
        h('button', { type: 'button', onclick: () => load().catch(fail) }, t('devices.refresh'))),
      message,
      list,
      h('section', { class: 'tile allow' },
        h('div', { class: 'row' }, h('strong', {}, t('devices.allow_title')), allowBadge, allowButton),
        h('p', { class: 'hint' }, t('devices.allow_desc'))),
      h('details', { class: 'notes' }, h('summary', {}, t('devices.hints')), limits)));
    await load();
  },
};
