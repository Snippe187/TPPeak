// Anforderung 14: Sicherheits-Hinweise bei unbekannten neuen Geräten und vielen Fehl-Anmeldungen (SSH).
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

const mod = {
  id: 'security', req: 14, group: 'protect', status: 'basic',
  strings: {
    de: {
      title: 'Sicherheit',
      intro: 'Meldet unbekannte neue Geräte im Netz und viele fehlgeschlagene Anmeldeversuche. Bei einem Hinweis erscheint oben ein gelbes Symbol.',
      enable: 'Hinweise einschalten', threshold: 'Hinweis ab so vielen Fehl-Anmeldungen (SSH)',
      save: 'Speichern', saved: 'Gespeichert.', first_on: 'Beim ersten Einschalten gelten alle Geräte, die gerade im Netz sind, als bekannt.',
      notice_unknown: '{n} unbekannte(s) Gerät(e)', notice_failed: '{n} Fehl-Anmeldungen',
      unknown_title: 'Unbekannte Geräte', none: 'Keine unbekannten Geräte.', off: 'Die Hinweise sind ausgeschaltet.',
      acknowledge: 'Als bekannt markieren', acknowledge_all: 'Alle als bekannt markieren', in_devices: 'In der Geräteliste bearbeiten',
      first_seen: 'Erstmals gesehen: {date}', online: 'online', offline: 'offline', unnamed: 'Unbenanntes Gerät',
      failed_title: 'Fehlgeschlagene Anmeldungen (SSH)', failed_count: '{n} im aktuellen Systemprotokoll', failed_none: 'Keine.',
      failed_unsupported: 'Dieses Gerät führt kein Systemprotokoll, das ich lesen kann.',
      failed_note: 'Fehlgeschlagene Anmeldungen an dieser Weboberfläche werden nicht erfasst. Das Systemprotokoll ist klein und wird beim Neustart gelöscht, die Zahl zeigt also nur die jüngste Zeit.',
      from: 'von',
      limits: 'Grenzen: Ein Gerät mit wechselnder MAC-Adresse (viele Handys tun das je Netz) erscheint jedes Mal als neu. Die Erkennung sieht nur Geräte, die mit diesem Gerät sprechen.',
    },
    en: {
      title: 'Security',
      intro: 'Reports unknown new devices on the network and many failed sign-in attempts. When there is an alert a yellow icon appears at the top.',
      enable: 'Turn on alerts', threshold: 'Alert at this many failed sign-ins (SSH)',
      save: 'Save', saved: 'Saved.', first_on: 'When turned on for the first time, all devices currently on the network count as known.',
      notice_unknown: '{n} unknown device(s)', notice_failed: '{n} failed sign-ins',
      unknown_title: 'Unknown devices', none: 'No unknown devices.', off: 'Alerts are turned off.',
      acknowledge: 'Mark as known', acknowledge_all: 'Mark all as known', in_devices: 'Edit in device list',
      first_seen: 'First seen: {date}', online: 'online', offline: 'offline', unnamed: 'Unnamed device',
      failed_title: 'Failed sign-ins (SSH)', failed_count: '{n} in the current system log', failed_none: 'None.',
      failed_unsupported: 'This device keeps no system log that I can read.',
      failed_note: 'Failed sign-ins on this web interface are not recorded. The system log is small and cleared on reboot, so the count only shows recent times.',
      from: 'from',
      limits: 'Limits: a device with a changing MAC address (many phones do per network) shows up as new every time. Detection only sees devices that talk to this device.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { class: 'hint', role: 'status' });
    const fail = (e) => { message.textContent = errorText(e); };
    const data = await api.call('tppeak.security', 'get');

    const enable = h('input', { type: 'checkbox', checked: data.enabled });
    const threshold = h('input', { type: 'number', min: 1, max: 100, step: 1, value: data.threshold });
    const form = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        const n = Number(threshold.value);
        if (!Number.isInteger(n) || n < 1 || n > 100) return;
        try {
          await api.call('tppeak.security', 'set', { enabled: enable.checked, threshold: n });
          message.textContent = t('security.saved');
          root.replaceChildren();
          await mod.render(root, { api });
        } catch (err) { fail(err); }
      },
    },
    h('label', { class: 'choice' }, enable, h('span', {}, t('security.enable'))),
    h('label', {}, t('security.threshold'), threshold),
    !data.enabled && h('p', { class: 'hint' }, t('security.first_on')),
    h('button', { class: 'primary' }, t('security.save')));

    const refresh = async () => {
      try { root.replaceChildren(); await mod.render(root, { api }); } catch (e) { fail(e); }
    };
    const act = async (method, args) => {
      try { await api.call('tppeak.security', method, args); await refresh(); } catch (e) { fail(e); }
    };

    const label = (d) => d.hostname || t('security.unnamed');
    const unknown = !data.enabled ? [h('p', { class: 'hint' }, t('security.off'))]
      : data.unknown.length ? data.unknown.map((d) => h('article', { class: 'device' }, h('div', { class: 'device-head static' },
        h('span', { class: `dot${d.online ? ' online' : ''}`, title: t(d.online ? 'security.online' : 'security.offline') }),
        h('span', { class: 'device-main' }, h('strong', {}, label(d)),
          h('span', { class: 'hint' }, [d.ip, d.mac].filter(Boolean).join('  ·  ')),
          d.first_seen > 0 && h('span', { class: 'hint' }, t('security.first_seen', { date: new Date(d.first_seen * 1000).toLocaleString() }))),
        h('span', { class: 'device-tags' },
          h('button', { type: 'button', onclick: () => act('acknowledge', { mac: d.mac }) }, t('security.acknowledge')),
          h('a', { href: '#/devices' }, t('security.in_devices'))))))
        : [h('p', {}, t('security.none'))];

    const failed = !data.failed.supported ? h('p', { class: 'hint' }, t('security.failed_unsupported'))
      : data.failed.count === 0 ? h('p', {}, t('security.failed_none'))
        : h('div', {}, h('p', {}, t('security.failed_count', { n: data.failed.count })),
          h('ul', {}, data.failed.recent.map((f) => h('li', {}, `${f.time} ${t('security.from')} ${f.ip}`))));

    root.append(h('div', { class: 'devices' },
      h('p', {}, t('security.intro')), message, form,
      h('h3', { class: 'section-title' }, t('security.unknown_title')),
      ...unknown,
      data.enabled && data.unknown.length > 1 && h('button', { type: 'button', onclick: () => act('acknowledge_all', {}) }, t('security.acknowledge_all')),
      h('h3', { class: 'section-title' }, t('security.failed_title')),
      failed, h('p', { class: 'hint' }, t('security.failed_note')),
      h('p', { class: 'hint' }, t('security.limits'))));
  },
};

export default mod;
