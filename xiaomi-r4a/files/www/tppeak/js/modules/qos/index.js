// Anforderung 9: Priorisierung. Bandbreite begrenzen, gleichmäßig verteilen, Geräte bevorzugen (Upload).
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

const MAX_MBIT = 10000;
const PRIORITIES = ['none', 'high', 'low'];

export default {
  id: 'qos', req: 9, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'Priorisierung',
      intro: 'Begrenzt die Bandbreite knapp unter deinem echten Tempo und verteilt sie gleichmäßig auf alle Geräte. So bleibt das Netz auch bei voller Leitung reaktionsschnell. Einzelne Geräte lassen sich beim Hochladen bevorzugen oder zurückstellen.',
      ap_mode: 'Im Access-Point-Modus sieht dieses Gerät den Internetverkehr nicht. Die Priorisierung gehört dann auf den vorgeschalteten Router.',
      missing: 'Das Paket für die Priorisierung (sqm-scripts) ist in diesem Image nicht eingebaut.',
      limits: 'Grenzen: Die Rechenleistung dieses Geräts begrenzt die schnellste mögliche Einstellung. Bei sehr schnellen Anschlüssen kann das Gerät selbst zum Engpass werden. Das ist nicht gemessen. Die Funktion schaltet außerdem das Flow-Offloading der Firewall ab, falls es an war.',
      state: 'Priorisierung', on: 'an', off: 'aus', enable: 'Priorisierung einschalten',
      down: 'Download in Mbit/s', up: 'Upload in Mbit/s', hint_speed: 'Trage etwa 90 bis 95 % des Tempos ein, das du tatsächlich erreichst. Ein zu hoher Wert wirkt nicht, ein zu niedriger verschenkt Geschwindigkeit.',
      save: 'Speichern', saved: 'Gespeichert. Die Warteschlange wird neu gestartet, die Verbindung kann kurz stocken.',
      err_rate: 'Bitte ganze Zahlen von 1 bis 10000 eintragen.',
      devices: 'Geräte', priority: 'Vorrang beim Hochladen', p_none: 'Normal', p_high: 'Hoch', p_low: 'Niedrig',
      saved_priority: 'Gespeichert.', priority_note: 'Hoch: deine Daten werden beim Hochladen zuerst gesendet (Telefonie, Videokonferenz). Niedrig: Hintergrund-Uploads weichen allem anderen. Beim Herunterladen lässt sich nicht je Gerät bevorzugen, dort wird gleichmäßig verteilt.',
      apps_title: 'Anwendungen', apps_intro: 'Bevorzuge oder bremse bestimmte Arten von Verkehr beim Hochladen, für alle Geräte.',
      apps_note: 'Erkannt wird nur über Protokoll und Port. Viele Programme nutzen wechselnde oder verschlüsselte Ports und werden so nicht erfasst. Ein Vorrang für ein einzelnes Gerät gilt vor diesen Profilen.',
      app_calls: 'Anrufe und Videokonferenzen', app_games: 'Online-Spiele', app_filesharing: 'Tauschbörsen (Torrent)',
      a_off: 'Aus', a_high: 'Hoch', a_low: 'Niedrig', ports: 'Ports',
      need_on: 'Die Vorrang-Einstellungen wirken erst, wenn die Priorisierung eingeschaltet ist.', no_devices: 'Keine Geräte gefunden.',
    },
    en: {
      title: 'Prioritisation',
      intro: 'Limits bandwidth slightly below your real speed and shares it evenly between all devices, so the network stays responsive even with a saturated line. Individual devices can be favoured or held back when uploading.',
      ap_mode: 'In access point mode this device does not see the internet traffic. Prioritisation belongs on the upstream router then.',
      missing: 'The package for prioritisation (sqm-scripts) is not included in this image.',
      limits: 'Limits: this device’s processing power limits the fastest possible setting. On very fast connections the device itself can become the bottleneck. This is not measured. The function also turns off the firewall’s flow offloading if it was on.',
      state: 'Prioritisation', on: 'on', off: 'off', enable: 'Turn on prioritisation',
      down: 'Download in Mbit/s', up: 'Upload in Mbit/s', hint_speed: 'Enter about 90 to 95 % of the speed you actually get. A value that is too high has no effect, one that is too low wastes speed.',
      save: 'Save', saved: 'Saved. The queue restarts, the connection may stall briefly.',
      err_rate: 'Please enter whole numbers from 1 to 10000.',
      devices: 'Devices', priority: 'Upload priority', p_none: 'Normal', p_high: 'High', p_low: 'Low',
      saved_priority: 'Saved.', priority_note: 'High: your data is sent first when uploading (calls, video conferences). Low: background uploads give way to everything else. Downloads cannot be prioritised per device, they are shared evenly.',
      apps_title: 'Applications', apps_intro: 'Favour or hold back certain kinds of traffic when uploading, for all devices.',
      apps_note: 'Detection is by protocol and port only. Many programs use changing or encrypted ports and are not caught. A priority set for a single device takes precedence over these profiles.',
      app_calls: 'Calls and video conferences', app_games: 'Online games', app_filesharing: 'File sharing (torrent)',
      a_off: 'Off', a_high: 'High', a_low: 'Low', ports: 'Ports',
      need_on: 'The priority settings only take effect once prioritisation is turned on.', no_devices: 'No devices found.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { role: 'status' });
    const fail = (e) => { message.textContent = errorText(e); };
    const data = await api.call('tppeak.qos', 'get');
    let devices = [];
    try { devices = (await api.call('tppeak.devices', 'list')).devices ?? []; } catch { /* Liste bleibt leer */ }
    const label = (d) => d.alias || d.hostname || d.mac;
    const chosen = new Map(data.priorities.map((p) => [p.mac, p.priority]));

    const blocked = data.mode !== 'router';
    const enable = h('input', { type: 'checkbox', checked: data.enabled, disabled: blocked || !data.installed });
    const down = h('input', { type: 'number', min: 1, max: MAX_MBIT, step: 1, value: data.down || '', disabled: blocked || !data.installed });
    const up = h('input', { type: 'number', min: 1, max: MAX_MBIT, step: 1, value: data.up || '', disabled: blocked || !data.installed });

    const form = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        const rates = [Number(down.value), Number(up.value)];
        const valid = rates.every((r) => Number.isInteger(r) && r >= 1 && r <= MAX_MBIT);
        if (enable.checked && !valid) { message.textContent = t('qos.err_rate'); return; }
        try {
          await api.call('tppeak.qos', 'set', { enabled: enable.checked, down: valid ? rates[0] : 0, up: valid ? rates[1] : 0 });
          message.textContent = t('qos.saved');
          data.enabled = enable.checked;
        } catch (err) { fail(err); }
      },
    },
    h('label', { class: 'choice' }, enable, h('span', {}, t('qos.enable'))),
    h('div', { class: 'row' }, h('label', {}, t('qos.down'), down), h('label', {}, t('qos.up'), up)),
    h('p', { class: 'hint' }, t('qos.hint_speed')),
    h('button', { class: 'primary', disabled: blocked || !data.installed }, t('qos.save')));

    const rows = devices.length ? devices.map((d) => {
      const select = h('select', {
        'aria-label': `${t('qos.priority')}: ${label(d)}`, disabled: blocked || !data.installed,
        onchange: async () => {
          try {
            await api.call('tppeak.qos', 'set_priority', { mac: d.mac, priority: select.value });
            chosen.set(d.mac, select.value);
            message.textContent = t('qos.saved_priority');
          } catch (e) { fail(e); select.value = chosen.get(d.mac) ?? 'none'; }
        },
      }, PRIORITIES.map((p) => h('option', { value: p, selected: p === (chosen.get(d.mac) ?? 'none') }, t(`qos.p_${p}`))));
      return h('article', { class: 'device' }, h('div', { class: 'device-head static' },
        h('span', { class: `dot${d.online ? ' online' : ''}` }),
        h('span', { class: 'device-main' }, h('strong', {}, label(d)), h('span', { class: 'hint' }, [d.ip, d.mac].filter(Boolean).join('  ·  '))),
        h('span', { class: 'device-tags' }, select)));
    }) : [h('p', {}, t('qos.no_devices'))];

    root.append(h('div', { class: 'devices' },
      h('p', {}, t('qos.intro')),
      blocked && h('p', { class: 'tile warn' }, t('qos.ap_mode')),
      !blocked && !data.installed && h('p', { class: 'tile warn' }, t('qos.missing')),
      h('p', { class: 'hint' }, t('qos.limits')),
      message, form,
      h('h3', { class: 'section-title' }, t('qos.devices')),
      !data.enabled && !blocked && h('p', { class: 'hint' }, t('qos.need_on')),
      h('p', { class: 'hint' }, t('qos.priority_note')),
      ...rows,
      h('h3', { class: 'section-title' }, t('qos.apps_title')),
      h('p', {}, t('qos.apps_intro')),
      ...(data.apps ?? []).map((a) => h('article', { class: 'device' }, h('div', { class: 'device-head static' },
        h('span', { class: 'device-main' }, h('strong', {}, t(`qos.app_${a.id}`)),
          h('span', { class: 'hint' }, `${a.proto.join('/').toUpperCase()} · ${t('qos.ports')} ${a.ports.join(', ')}`)),
        h('span', { class: 'device-tags' }, (() => {
          const select = h('select', {
            'aria-label': t(`qos.app_${a.id}`), disabled: blocked || !data.installed,
            onchange: async () => {
              try {
                await api.call('tppeak.qos', 'set_app', { app: a.id, priority: select.value });
                a.priority = select.value;
                message.textContent = t('qos.saved_priority');
              } catch (e) { fail(e); select.value = a.priority; }
            },
          }, ['off', 'high', 'low'].map((p) => h('option', { value: p, selected: p === a.priority }, t(`qos.a_${p}`))));
          return select;
        })())))),
      h('p', { class: 'hint' }, t('qos.apps_note'))));
  },
};
