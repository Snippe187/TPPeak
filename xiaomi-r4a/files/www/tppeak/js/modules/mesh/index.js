// Anforderung 17: Roaming-Gruppe aus mehreren TPPeak-Geräten. Kein Funk-Mesh, siehe docs/ARCHITEKTUR.md.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

const MAX_FILE = 4000;

function randomDomain() {
  const bytes = crypto.getRandomValues(new Uint8Array(2));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readGroupFile(file) {
  if (!file || file.size > MAX_FILE) return null;
  const text = await file.text();
  try {
    const d = JSON.parse(text);
    return d?.format === 'tppeak-mesh' && d.schema === 1 && typeof d.ssid === 'string' ? { text, ssid: d.ssid, roaming: d.roaming } : null;
  } catch { return null; }
}

export default {
  id: 'mesh', req: 17, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'Mesh und Roaming',
      intro: 'Mehrere TPPeak-Geräte senden dasselbe WLAN, und deine Geräte wechseln unterwegs zum besten. Die Geräte hängen per Kabel im selben Netz, alle außer dem Router im Access-Point-Modus. Ein Funk-Mesh ohne Kabel gibt es noch nicht.',
      steps_title: 'So richtest du es ein',
      step1: 'Zweites Gerät einrichten (Access-Point-Modus) und per Kabel mit dem Netz verbinden.',
      step2: 'Hier auf dem ersten Gerät „Gruppe exportieren“, die Datei auf dem zweiten Gerät unter „Gruppe einlesen“ öffnen.',
      step3: 'Beide Geräte auf verschiedene Funkkanäle stellen, damit sie sich nicht stören. Das geht in dieser Version noch nicht über die Oberfläche.',
      roaming: 'Schnelles Roaming', r: '802.11r: schnelles Umschalten zwischen den Geräten', k: '802.11k: Nachbarlisten für die Geräte',
      v: '802.11v: Geräte gezielt zum besseren Gerät lenken (braucht die volle wpad-Variante)', domain: 'Gruppenkennung (4 Zeichen, 0–9 und a–f)',
      new_domain: 'Neu erzeugen', save: 'Speichern', saved: 'Gespeichert. Das WLAN wird neu geladen.',
      r_note: '802.11r klappt nicht mit jedem Gerät. Verbindet sich ein altes Gerät nicht mehr, schalte es aus.',
      usteer_title: 'Steuerung mit usteer', usteer_on: 'usteer einschalten (Geräte tauschen Messwerte aus und lenken Clients)',
      min_snr: 'Mindest-Signalabstand in dB (0 = nicht eingreifen)', usteer_missing: 'usteer ist in diesem Image nicht eingebaut.',
      usteer_note: 'usteer arbeitet nur zusammen, wenn es auf allen Geräten der Gruppe läuft. Ein hoher Wert trennt Geräte mit schwachem Signal, auch wenn kein besseres Gerät in der Nähe ist.',
      group_title: 'Gruppe', export: 'Gruppe exportieren', import: 'Gruppe einlesen', file: 'Gruppendatei',
      secret: 'Die Datei ist NICHT verschlüsselt und enthält den WLAN-Schlüssel. Wie ein Passwort behandeln.',
      export_done: 'Datei erstellt.', bad_file: 'Das ist keine gültige TPPeak-Gruppendatei.',
      confirm_import: 'Die Gruppe „{ssid}“ übernehmen? WLAN-Name, WLAN-Passwort, Land und Roaming dieses Geräts werden ersetzt, das WLAN lädt neu und alle Geräte verbinden sich neu.',
      imported: 'Übernommen. Das WLAN wird neu geladen.',
      rejected: 'Abgelehnt: Datei ungültig, oder das WLAN-Passwort gleicht dem Admin-Passwort oder gehört zum Gastnetz.',
      no_usteer: 'usteer fehlt in diesem Image.',
    },
    en: {
      title: 'Mesh and roaming',
      intro: 'Several TPPeak devices broadcast the same Wi-Fi and your devices switch to the best one as you move. The devices are wired into the same network, all except the router in access point mode. There is no wireless mesh without a cable yet.',
      steps_title: 'How to set it up',
      step1: 'Set up the second device (access point mode) and connect it to the network by cable.',
      step2: 'On this first device choose “Export group”, then open the file on the second device under “Import group”.',
      step3: 'Put both devices on different radio channels so they do not interfere. This is not possible via the UI in this version yet.',
      roaming: 'Fast roaming', r: '802.11r: fast switching between the devices', k: '802.11k: neighbour lists for the clients',
      v: '802.11v: steer clients towards the better device (needs the full wpad variant)', domain: 'Group ID (4 characters, 0–9 and a–f)',
      new_domain: 'Generate new', save: 'Save', saved: 'Saved. Wi-Fi is reloading.',
      r_note: '802.11r does not work with every device. If an old device can no longer connect, turn it off.',
      usteer_title: 'Steering with usteer', usteer_on: 'Turn on usteer (devices share measurements and steer clients)',
      min_snr: 'Minimum signal margin in dB (0 = do not intervene)', usteer_missing: 'usteer is not included in this image.',
      usteer_note: 'usteer only cooperates if it runs on all devices of the group. A high value disconnects devices with weak signal even when no better device is nearby.',
      group_title: 'Group', export: 'Export group', import: 'Import group', file: 'Group file',
      secret: 'The file is NOT encrypted and contains the Wi-Fi key. Treat it like a password.',
      export_done: 'File created.', bad_file: 'This is not a valid TPPeak group file.',
      confirm_import: 'Adopt the group “{ssid}”? Wi-Fi name, Wi-Fi password, country and roaming of this device are replaced, Wi-Fi reloads and all devices reconnect.',
      imported: 'Adopted. Wi-Fi is reloading.',
      rejected: 'Rejected: invalid file, or the Wi-Fi password equals the admin password or belongs to the guest network.',
      no_usteer: 'usteer is missing in this image.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { role: 'status' });
    const fail = (e) => { message.textContent = e.code === 'not_installed' ? t('mesh.no_usteer') : errorText(e); };
    const data = await api.call('tppeak.mesh', 'get');

    const check = (key, label, on) => {
      const box = h('input', { type: 'checkbox', checked: on });
      return { box, element: h('label', { class: 'choice' }, box, h('span', {}, t(label))) };
    };
    const r = check('r', 'mesh.r', data.roaming.r);
    const k = check('k', 'mesh.k', data.roaming.k);
    const vv = check('v', 'mesh.v', data.roaming.v);
    const domain = h('input', { value: data.roaming.domain || randomDomain(), maxLength: 4, pattern: '[0-9a-f]{4}', autocomplete: 'off' });
    const roamingForm = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        try {
          await api.call('tppeak.mesh', 'set_roaming', { r: r.box.checked, k: k.box.checked, v: vv.box.checked, domain: domain.value });
          message.textContent = t('mesh.saved');
        } catch (err) { message.textContent = err.code === 'invalid' ? t('mesh.rejected') : errorText(err); }
      },
    },
    h('h2', {}, t('mesh.roaming')), r.element, k.element, vv.element,
    h('label', {}, t('mesh.domain'), h('div', { class: 'row' }, domain,
      h('button', { type: 'button', onclick: () => { domain.value = randomDomain(); } }, t('mesh.new_domain')))),
    h('p', { class: 'hint' }, t('mesh.r_note')),
    h('button', { class: 'primary' }, t('mesh.save')));

    const usteerOn = check('u', 'mesh.usteer_on', data.usteer.enabled);
    usteerOn.box.disabled = !data.usteer.installed;
    const snr = h('input', { type: 'number', min: 0, max: 60, step: 1, value: data.usteer.min_snr, disabled: !data.usteer.installed });
    const usteerForm = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        try {
          await api.call('tppeak.mesh', 'set_usteer', { enabled: usteerOn.box.checked, min_snr: Number(snr.value) || 0 });
          message.textContent = t('mesh.saved');
        } catch (err) { fail(err); }
      },
    },
    h('h2', {}, t('mesh.usteer_title')),
    !data.usteer.installed && h('p', { class: 'warn tile' }, t('mesh.usteer_missing')),
    usteerOn.element, h('label', {}, t('mesh.min_snr'), snr), h('p', { class: 'hint' }, t('mesh.usteer_note')),
    h('button', { class: 'primary', disabled: !data.usteer.installed }, t('mesh.save')));

    const file = h('input', { type: 'file', accept: '.json,application/json' });
    const groupBox = h('section', { class: 'tile' },
      h('h2', {}, t('mesh.group_title')),
      h('p', { class: 'tile warn' }, t('mesh.secret')),
      h('button', {
        type: 'button',
        onclick: async () => {
          try {
            const { content } = await api.call('tppeak.mesh', 'export_group');
            const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
            h('a', { href: url, download: 'tppeak-mesh-gruppe.json' }).click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            message.textContent = t('mesh.export_done');
          } catch (e) { fail(e); }
        },
      }, t('mesh.export')),
      h('label', {}, t('mesh.file'), file),
      h('button', {
        type: 'button',
        onclick: async () => {
          const group = await readGroupFile(file.files[0]);
          if (!group) { message.textContent = t('mesh.bad_file'); return; }
          if (!confirm(t('mesh.confirm_import', { ssid: group.ssid }))) return;
          try {
            await api.call('tppeak.mesh', 'import_group', { content: group.text });
            message.textContent = t('mesh.imported');
          } catch (e) { message.textContent = e.code === 'invalid' ? t('mesh.rejected') : errorText(e); }
        },
      }, t('mesh.import')));

    root.append(h('div', { class: 'devices' },
      h('p', {}, t('mesh.intro')),
      h('section', { class: 'tile' }, h('h2', {}, t('mesh.steps_title')),
        h('ol', {}, ['step1', 'step2', 'step3'].map((s) => h('li', {}, t(`mesh.${s}`))))),
      message, roamingForm, usteerForm, groupBox));
  },
};
