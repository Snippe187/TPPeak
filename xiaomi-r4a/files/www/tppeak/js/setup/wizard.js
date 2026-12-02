// Einrichtungsassistent: 1 Modus -> 2 Grundeinrichtung -> 3 Prüfen und anwenden.
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { checkSetup, validAdminPassword } from '../core/validate.js';
import { ZONES, DEFAULT_ZONE } from '../core/zones.js';
import { readBackupFile } from '../core/backupfile.js';
import { errorText } from '../core/errors.js';

// Außerhalb von render(), damit Eingaben einen Sprachwechsel überleben. Nur im Arbeitsspeicher.
const state = { step: 0, mode: 'ap', hostname: 'tppeak', country: 'DE', zone: DEFAULT_ZONE, update_auto: false, ssid: '', wifi_key: '', admin_password: '', admin_repeat: '' };
// Gewählte Sicherungsdatei; getrennt von state, weil state komplett an setup_apply geht.
let backup = null;
let filePassword = '';

const strings = {
  de: {
    title: 'Einrichtung', step: 'Schritt {n} von 3',
    mode: 'Betriebsart', mode_ap: 'Access Point',
    mode_ap_desc: 'Hängt per Kabel am vorhandenen Router. Kein eigenes Subnetz, kein DHCP.',
    mode_router: 'Router', mode_router_desc: 'Eigenes Subnetz mit DHCP, NAT und Firewall.',
    mode_restore: 'Sicherung einspielen', mode_restore_desc: 'Einstellungen aus einer eigenen TPPeak-Sicherung übernehmen.',
    backup_file: 'Sicherungsdatei', backup_loaded: 'Geladen: Sicherung vom {date}, Betriebsart {mode}.',
    backup_note: 'Das Admin-Passwort steckt nicht in der Sicherung und wird hier neu vergeben. Nur eigene Sicherungen verwenden.',
    backup_encrypted: 'Verschlüsselte Sicherung. Gib das Passwort ein, mit dem sie erstellt wurde.', file_password: 'Passwort der Sicherung',
    err_file_password: 'Das Passwort der Sicherung stimmt nicht, oder die Datei ist beschädigt.', restore_warning: 'Danach startet das Gerät mit den Einstellungen aus der Sicherung neu. Die Adresse kann sich ändern.',
    stored_hostname: '‹gespeicherter-Gerätename›',
    err_backup: 'Bitte eine gültige TPPeak-Sicherung wählen.',
    err_rejected: 'Abgelehnt: Datei ungültig, oder das Admin-Passwort gleicht einem WLAN-Passwort aus der Sicherung.',
    update_auto: 'Regelmäßig nach neuen Versionen suchen',
    update_hint: 'Das Gerät fragt dann täglich bei GitHub nach einer neueren Version (dorthin geht nur die Adresse deines Anschlusses, keine Geräte-Daten) und zeigt ein Symbol. Es wird nichts installiert. Rhythmus und Uhrzeit stellst du später unter „Updates“ ein. Ohne Haken fragt das Gerät nie von selbst.',
    basics: 'Grundeinrichtung', hostname: 'Gerätename', country: 'WLAN-Land (2 Buchstaben)', zone: 'Zeitzone',
    ssid: 'WLAN-Name (2,4 und 5 GHz)', wifi_key: 'WLAN-Passwort (8–63 Zeichen)',
    admin: 'Admin-Passwort (mindestens 10 Zeichen)', admin_repeat: 'Admin-Passwort wiederholen',
    review: 'Prüfen', next: 'Weiter', back: 'Zurück', apply: 'Anwenden und neu starten',
    ap_warning: 'Im Access-Point-Modus vergibt dein vorhandener Router die Adresse. Danach das Gerät über http://{hostname}.lan oder die Adresse aus der Geräteliste des Routers aufrufen. Ob der Name auflöst, hängt vom Router ab.',
    router_warning: 'Danach ist das Gerät im eigenen Netz unter http://192.168.1.1 erreichbar. Nutzt der vorgeschaltete Router dasselbe Netz, gibt es einen Adresskonflikt.',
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
    mode_router: 'Router', mode_router_desc: 'Own subnet with DHCP, NAT and firewall.',
    mode_restore: 'Restore backup', mode_restore_desc: 'Take over settings from your own TPPeak backup.',
    backup_file: 'Backup file', backup_loaded: 'Loaded: backup from {date}, mode {mode}.',
    backup_note: 'The admin password is not part of the backup and is set anew here. Only use your own backups.',
    backup_encrypted: 'Encrypted backup. Enter the password it was created with.', file_password: 'Backup password',
    err_file_password: 'The backup password is wrong, or the file is damaged.', restore_warning: 'Afterwards the device restarts with the settings from the backup. The address may change.',
    stored_hostname: '‹stored-device-name›',
    err_backup: 'Please choose a valid TPPeak backup.',
    err_rejected: 'Rejected: invalid file, or the admin password equals a Wi-Fi password in the backup.',
    update_auto: 'Check for new versions regularly',
    update_hint: 'The device then asks GitHub daily for a newer version (only your connection’s address goes there, no device data) and shows an icon. Nothing is installed. You set frequency and time later under “Updates”. Without the tick the device never checks on its own.',
    basics: 'Basic settings', hostname: 'Device name', country: 'Wi-Fi country (2 letters)', zone: 'Time zone',
    ssid: 'Wi-Fi name (2.4 and 5 GHz)', wifi_key: 'Wi-Fi password (8–63 characters)',
    admin: 'Admin password (at least 10 characters)', admin_repeat: 'Repeat admin password',
    review: 'Review', next: 'Next', back: 'Back', apply: 'Apply and reboot',
    ap_warning: 'In access point mode your existing router assigns the address. Afterwards open http://{hostname}.lan or the address shown in the router’s device list. Whether the name resolves depends on the router.',
    router_warning: 'Afterwards the device is reachable in its own network at http://192.168.1.1. If the upstream router uses the same network, the addresses will clash.',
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

  let content;
  if (state.step === 0) {
    content = [h('h2', {}, t('setup.mode')), choice('ap'), choice('router'), choice('restore'),
      h('button', { class: 'primary' }, t('setup.next'))];
  } else if (state.mode === 'restore') {
    const info = h('p', { class: 'hint' });
    const pwLabel = h('label', { hidden: !backup?.encrypted }, t('setup.file_password'),
      h('input', { type: 'password', autocomplete: 'off', maxLength: 128, oninput: (e) => { filePassword = e.target.value; } }));
    const describe = () => {
      pwLabel.hidden = !backup?.encrypted;
      info.textContent = !backup ? '' : backup.encrypted ? t('setup.backup_encrypted') : t('setup.backup_loaded', {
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
          filePassword = '';
          error.textContent = backup ? '' : t('setup.err_backup');
          describe();
        },
      })), info,
      pwLabel,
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
    h('div', { class: 'tile' },
      h('label', { class: 'choice' }, h('input', { type: 'checkbox', checked: state.update_auto, onchange: (e) => { state.update_auto = e.target.checked; } }), h('span', {}, t('setup.update_auto'))),
      h('p', { class: 'hint' }, t('setup.update_hint'))),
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
      state.wifi_key = state.admin_password = state.admin_repeat = '';
      state.step = 0;
      backup = null;
      filePassword = '';
      ctx.api.logout();
      ctx.onDone();
      root.replaceChildren(done);
    } catch (err) {
      error.textContent = state.mode === 'restore' && err.code === 'password' ? t('setup.err_file_password')
        : state.mode === 'restore' && err.code === 'invalid' ? t('setup.err_rejected') : errorText(err);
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
            : backup.encrypted && !filePassword ? 'setup.err_file_password'
              : state.admin_password !== state.admin_repeat ? 'setup.err_repeat' : null;
        if (problem) { error.textContent = t(problem); return undefined; }
        const { text, mode } = backup;
        return submit(e.submitter,
          () => ctx.api.call('tppeak.backup', 'restore', { content: text, admin_password: state.admin_password, file_password: filePassword }),
          mode ? t(`setup.${mode}_warning`, { hostname: t('setup.stored_hostname') }) : t('setup.restore_warning'));
      }
      state.country = state.country.toUpperCase();
      const problem = checkSetup(state) ?? (state.admin_password !== state.admin_repeat ? 'setup.err_repeat' : null);
      if (problem) { error.textContent = t(problem); return; }
      if (state.step === 1) return go(2);
      const { admin_repeat, step, ...config } = state;
      return submit(e.submitter, () => ctx.api.call('tppeak', 'setup_apply', config), warning());
    },
  }, h('h1', {}, t('setup.title')), h('p', { class: 'hint' }, state.mode === 'restore' && state.step === 1 ? '' : t('setup.step', { n: state.step + 1 })), content, error));
}

export default { strings, render };
