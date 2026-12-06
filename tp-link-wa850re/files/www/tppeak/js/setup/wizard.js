// Einrichtungsassistent: 1 Modus -> 2 Grundeinrichtung -> 3 Prüfen und anwenden.
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { checkSetup, validAdminPassword } from '../core/validate.js';
import { ZONES, DEFAULT_ZONE } from '../core/zones.js';
import { readBackupFile } from '../core/backupfile.js';
import { errorText } from '../core/errors.js';
import { upstreamPicker } from '../core/upstream.js';

// Außerhalb von render(), damit Eingaben einen Sprachwechsel überleben. Nur im Arbeitsspeicher.
const state = { step: 0, mode: 'ap', hostname: 'tppeak', country: 'DE', zone: DEFAULT_ZONE, upstream_ssid: '', upstream_key: '', ssid: '', wifi_key: '', admin_password: '', admin_repeat: '' };
// Gewählte Sicherungsdatei; getrennt von state, weil state komplett an setup_apply geht.
let backup = null;

const strings = {
  de: {
    title: 'Einrichtung', step: 'Schritt {n} von 3',
    mode: 'Betriebsart', mode_ap: 'Access Point',
    mode_ap_desc: 'Hängt per Kabel am vorhandenen Router. Kein eigenes Subnetz, kein DHCP.',
    mode_repeater: 'WLAN-Repeater', mode_repeater_desc: 'Verbindet sich per WLAN mit deinem Router und erweitert dessen Netz. Der Datendurchsatz sinkt etwa auf die Hälfte.',
    mode_restore: 'Sicherung einspielen', mode_restore_desc: 'Einstellungen aus einer eigenen TPPeak-Sicherung übernehmen.',
    backup_file: 'Sicherungsdatei', backup_loaded: 'Geladen: Sicherung vom {date}, Betriebsart {mode}.',
    backup_note: 'Das Admin-Passwort steckt nicht in der Sicherung und wird hier neu vergeben. Nur eigene Sicherungen verwenden.',
    restore_warning: 'Danach startet das Gerät mit den Einstellungen aus der Sicherung neu. Die Adresse kann sich ändern.',
    stored_hostname: '‹gespeicherter-Gerätename›',
    err_backup: 'Bitte eine gültige TPPeak-Sicherung wählen.',
    err_rejected: 'Abgelehnt: Datei ungültig, oder das Admin-Passwort gleicht einem WLAN-Passwort aus der Sicherung.',
    upstream_ssid: 'Name des vorhandenen WLANs (2,4 GHz)', upstream_key: 'Passwort des vorhandenen WLANs',
    err_upstream_ssid: 'Vorhandenes WLAN: Name mit 1 bis 32 Byte.', err_upstream_key: 'Vorhandenes WLAN: Passwort mit 8 bis 63 ASCII-Zeichen.',
    basics: 'Grundeinrichtung', hostname: 'Gerätename', country: 'WLAN-Land (2 Buchstaben)', zone: 'Zeitzone',
    ssid: 'WLAN-Name (2,4 GHz)', wifi_key: 'WLAN-Passwort (8–63 Zeichen)',
    admin: 'Admin-Passwort (mindestens 10 Zeichen)', admin_repeat: 'Admin-Passwort wiederholen',
    review: 'Prüfen', next: 'Weiter', back: 'Zurück', apply: 'Anwenden und neu starten',
    ap_warning: 'Im Access-Point-Modus vergibt dein vorhandener Router die Adresse. Danach das Gerät über http://{hostname}.lan oder die Adresse aus der Geräteliste des Routers aufrufen. Ob der Name auflöst, hängt vom Router ab.',
    repeater_warning: 'Das Gerät holt sich seine Adresse über deinen Router. Danach über http://{hostname}.lan oder die Adresse aus der Geräteliste des Routers aufrufen. Stimmt das WLAN-Passwort nicht, hilft ein Kabel oder der Werksreset.',
    done: 'Einstellungen übernommen. Das Gerät startet neu.',
    err_mode: 'Bitte eine Betriebsart wählen.', err_hostname: 'Gerätename: Buchstaben, Ziffern und Bindestrich, höchstens 32 Zeichen.',
    err_country: 'Ländercode aus 2 Großbuchstaben.', err_zone: 'Bitte eine Zeitzone aus der Liste wählen.', err_ssid: 'WLAN-Name: 1 bis 32 Byte.',
    err_wifi_key: 'WLAN-Passwort: 8 bis 63 ASCII-Zeichen.', err_admin: 'Admin-Passwort: mindestens 10 Zeichen.',
    err_same: 'Admin- und WLAN-Passwort müssen verschieden sein.', err_repeat: 'Die Admin-Passwörter stimmen nicht überein.',
  },
  en: {
    title: 'Setup', step: 'Step {n} of 3',
    mode: 'Operating mode', mode_ap: 'Access point',
    mode_ap_desc: 'Wired to your existing router. No own subnet, no DHCP.',
    mode_repeater: 'Wi-Fi repeater', mode_repeater_desc: 'Connects to your router over Wi-Fi and extends its network. Throughput drops to about half.',
    mode_restore: 'Restore backup', mode_restore_desc: 'Take over settings from your own TPPeak backup.',
    backup_file: 'Backup file', backup_loaded: 'Loaded: backup from {date}, mode {mode}.',
    backup_note: 'The admin password is not part of the backup and is set anew here. Only use your own backups.',
    restore_warning: 'Afterwards the device restarts with the settings from the backup. The address may change.',
    stored_hostname: '‹stored-device-name›',
    err_backup: 'Please choose a valid TPPeak backup.',
    err_rejected: 'Rejected: invalid file, or the admin password equals a Wi-Fi password in the backup.',
    upstream_ssid: 'Name of the existing Wi-Fi (2.4 GHz)', upstream_key: 'Password of the existing Wi-Fi',
    err_upstream_ssid: 'Existing Wi-Fi: name of 1 to 32 bytes.', err_upstream_key: 'Existing Wi-Fi: password of 8 to 63 ASCII characters.',
    basics: 'Basic settings', hostname: 'Device name', country: 'Wi-Fi country (2 letters)', zone: 'Time zone',
    ssid: 'Wi-Fi name (2.4 GHz)', wifi_key: 'Wi-Fi password (8–63 characters)',
    admin: 'Admin password (at least 10 characters)', admin_repeat: 'Repeat admin password',
    review: 'Review', next: 'Next', back: 'Back', apply: 'Apply and reboot',
    ap_warning: 'In access point mode your existing router assigns the address. Afterwards open http://{hostname}.lan or the address shown in the router’s device list. Whether the name resolves depends on the router.',
    repeater_warning: 'The device gets its address through your router. Afterwards open http://{hostname}.lan or the address in the router’s device list. If the Wi-Fi password is wrong, use a cable or a factory reset.',
    done: 'Settings applied. The device is rebooting.',
    err_mode: 'Please choose a mode.', err_hostname: 'Device name: letters, digits and hyphen, 32 characters max.',
    err_country: 'Country code of 2 capital letters.', err_zone: 'Please choose a time zone from the list.', err_ssid: 'Wi-Fi name: 1 to 32 bytes.',
    err_wifi_key: 'Wi-Fi password: 8 to 63 ASCII characters.', err_admin: 'Admin password: at least 10 characters.',
    err_same: 'Admin and Wi-Fi password must differ.', err_repeat: 'The admin passwords do not match.',
  },
};

function render(root, ctx) {
  const error = h('p', { class: 'error', role: 'alert' });
  const go = (step) => { state.step = step; root.replaceChildren(); render(root, ctx); };
  const field = (key, label, type = 'text', max = 128) => h('label', {}, t(`setup.${label}`), h('input', {
    type, value: state[key], maxLength: max, autocomplete: type === 'password' ? 'new-password' : 'off',
    oninput: (e) => { state[key] = e.target.value; },
  }));
  const choice = (value, disabled = false) => h('label', { class: 'tile choice' },
    h('input', { type: 'radio', name: 'mode', disabled, checked: state.mode === value, onchange: () => { state.mode = value; } }),
    h('span', {}, h('strong', {}, t(`setup.mode_${value}`)), h('br'), t(`setup.mode_${value}_desc`)));
  const back = (step) => h('button', { type: 'button', onclick: () => go(step) }, t('setup.back'));
  const warning = () => t(`setup.${state.mode}_warning`, { hostname: state.hostname });

  const upInput = h('input', { type: 'text', value: state.upstream_ssid, maxLength: 32, autocomplete: 'off', oninput: (e) => { state.upstream_ssid = e.target.value; } });
  let content;
  if (state.step === 0) {
    content = [h('h2', {}, t('setup.mode')), choice('ap'), choice('repeater'), choice('restore'),
      h('button', { class: 'primary' }, t('setup.next'))];
  } else if (state.mode === 'restore') {
    const info = h('p', { class: 'hint' });
    const describe = () => {
      info.textContent = !backup ? '' : t('setup.backup_loaded', {
        date: backup.created ? new Date(backup.created * 1000).toLocaleString() : '?',
        mode: t(`setup.mode_${backup.mode}`),
      });
    };
    describe();
    content = [h('h2', {}, t('setup.mode_restore')), h('div', { class: 'tile' },
      h('label', {}, t('setup.backup_file'), h('input', {
        type: 'file', accept: '.json,application/json',
        onchange: async (e) => {
          backup = await readBackupFile(e.target.files[0]);
          error.textContent = backup ? '' : t('setup.err_backup');
          describe();
        },
      })), info,
      h('p', { class: 'hint' }, t('setup.backup_note')),
      field('admin_password', 'admin', 'password'), field('admin_repeat', 'admin_repeat', 'password')),
    h('div', { class: 'row' }, back(0), h('button', { class: 'primary' }, t('setup.apply')))];
  } else if (state.step === 1) {
    content = [h('h2', {}, t('setup.basics')), h('div', { class: 'tile' },
      field('hostname', 'hostname', 'text', 32), field('country', 'country', 'text', 2),
      h('label', {}, t('setup.zone'), h('select', { onchange: (e) => { state.zone = e.target.value; } },
        ZONES.map((z) => h('option', { value: z, selected: z === state.zone }, z)))),
      field('ssid', 'ssid', 'text', 32), field('wifi_key', 'wifi_key', 'password', 63),
      field('admin_password', 'admin', 'password'), field('admin_repeat', 'admin_repeat', 'password')),
    state.mode === 'repeater' ? h('div', { class: 'tile' },
      upstreamPicker(ctx.api, upInput, false), h('label', {}, t('setup.upstream_ssid'), upInput), field('upstream_key', 'upstream_key', 'password', 63)) : '',
    h('div', { class: 'row' }, back(0), h('button', { class: 'primary' }, t('setup.next')))];
  } else {
    content = [h('h2', {}, t('setup.review')), h('div', { class: 'tile' },
      h('p', {}, `${t('setup.mode')}: ${t(`setup.mode_${state.mode}`)}`),
      h('p', {}, `${t('setup.hostname')}: ${state.hostname}`),
      h('p', {}, `${t('setup.ssid')}: ${state.ssid}`)),
    h('p', { class: 'tile warn' }, warning()),
    h('div', { class: 'row' }, back(1), h('button', { class: 'primary' }, t('setup.apply')))];
  }

  const submit = async (button, apply, after) => {
    if (button) button.disabled = true;
    try {
      // Frisches OpenWrt: root hat noch kein Passwort.
      await ctx.api.login('');
      await apply();
      const done = h('p', { class: 'tile' }, t('setup.done'), h('br'), after);
      state.upstream_key = state.wifi_key = state.admin_password = state.admin_repeat = '';
      state.step = 0;
      backup = null;
      ctx.api.logout();
      ctx.onDone();
      root.replaceChildren(done);
    } catch (err) {
      error.textContent = state.mode === 'restore' && err.code === 'invalid' ? t('setup.err_rejected') : errorText(err);
      if (button) button.disabled = false;
    }
  };

  root.append(h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      if (state.step === 0) return go(1);
      if (state.mode === 'restore') {
        const problem = !backup ? 'setup.err_backup'
          : !validAdminPassword(state.admin_password) ? 'setup.err_admin'
              : state.admin_password !== state.admin_repeat ? 'setup.err_repeat' : null;
        if (problem) { error.textContent = t(problem); return undefined; }
        const { text, mode: saved } = backup;
        return submit(e.submitter,
          () => ctx.api.call('tppeak.backup', 'restore', { content: text, admin_password: state.admin_password }),
          saved ? t(`setup.${saved}_warning`, { hostname: t('setup.stored_hostname') }) : t('setup.restore_warning'));
      }
      state.country = state.country.toUpperCase();
      const problem = checkSetup(state) ?? (state.admin_password !== state.admin_repeat ? 'setup.err_repeat' : null);
      if (problem) { error.textContent = t(problem); return; }
      if (state.step === 1) return go(2);
      const { admin_repeat, step, ...config } = state;
      if (config.mode !== 'repeater') config.upstream_ssid = config.upstream_key = '';
      return submit(e.submitter, () => ctx.api.call('tppeak', 'setup_apply', config), warning());
    },
  }, h('h1', {}, t('setup.title')), h('p', { class: 'hint' }, state.mode === 'restore' && state.step === 1 ? '' : t('setup.step', { n: state.step + 1 })), content, error));
}

export default { strings, render };
