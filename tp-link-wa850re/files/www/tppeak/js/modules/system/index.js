// Anforderungen 2 und 3 sowie Systemfunktionen: Geräteinfo, Hostname, Betriebsart, Admin-Passwort, Neustart, Werkseinstellung, Protokoll.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { upstreamPicker } from '../../core/upstream.js';
import { validAdminPassword, validSsid, validWifiKey } from '../../core/validate.js';

const HOSTNAME = /^[A-Za-z0-9]([A-Za-z0-9-]{0,30}[A-Za-z0-9])?$/;
export const validHostname = (s) => typeof s === 'string' && s.length >= 1 && s.length <= 32 && (s.length === 1 ? /^[A-Za-z0-9]$/.test(s) : HOSTNAME.test(s));

export default {
  id: 'system', req: 3, group: 'tppeak', status: 'basic',
  strings: {
    de: {
      title: 'System', version: 'Version', mode: 'Betriebsart', mode_ap: 'Access Point', mode_repeater: 'WLAN-Repeater',
      switch: 'Umschalten und neu starten', confirm: 'Betriebsart wirklich wechseln? Die Adresse des Geräts kann sich ändern.',
      switched: 'Betriebsart geändert. Das Gerät startet neu.',
      old: 'Aktuelles Passwort', new: 'Neues Admin-Passwort (mindestens 10 Zeichen)', change: 'Passwort ändern',
      changed: 'Passwort geändert. Das WLAN-Passwort bleibt unverändert.',
      device: 'Gerät', model: 'Modell', release: 'Betriebssystem', kernel: 'Kernel', flash: 'Freier Speicher (Flash)', flash_value: '{free} von {total} MB frei',
      hostname: 'Gerätename (Hostname)', hostname_save: 'Namen speichern', hostname_saved: 'Gespeichert. Andere Geräte sehen den neuen Namen nach einer Weile.',
      err_hostname: 'Name: 1 bis 32 Zeichen, nur Buchstaben, Ziffern und Bindestrich, nicht am Anfang oder Ende ein Bindestrich.',
      reboot: 'Neu starten', confirm_reboot: 'Das Gerät jetzt neu starten? Das Netz ist dabei kurz weg.', rebooting: 'Das Gerät startet neu.',
      reset_title: 'Werkseinstellung', reset_warning: 'Löscht ALLE Einstellungen auf diesem Gerät (Netz, WLAN, Passwörter). Danach startet der Einrichtungsassistent. Lege vorher eine Sicherung an.',
      reset_password: 'Admin-Passwort zur Bestätigung', reset: 'Alles löschen und neu starten',
      confirm_reset: 'Wirklich ALLE Einstellungen löschen? Das lässt sich nicht rückgängig machen.', reset_done: 'Zurückgesetzt. Das Gerät startet neu und zeigt danach den Einrichtungsassistenten.',
      reset_auth: 'Das Passwort stimmt nicht.',
      log_title: 'Systemprotokoll', log_load: 'Protokoll laden', log_empty: 'Das Protokoll ist leer.',
      log_note: 'Die letzten Zeilen. Es kann Adressen und Gerätenamen aus deinem Netz enthalten: nicht unbedacht weitergeben.',
    },
    en: {
      title: 'System', version: 'Version', mode: 'Operating mode', mode_ap: 'Access point', mode_repeater: 'Wi-Fi repeater',
      switch: 'Switch and reboot', confirm: 'Really switch mode? The device address may change.',
      switched: 'Mode changed. The device is rebooting.',
      old: 'Current password', new: 'New admin password (at least 10 characters)', change: 'Change password',
      changed: 'Password changed. The Wi-Fi password is unchanged.',
      device: 'Device', model: 'Model', release: 'Operating system', kernel: 'Kernel', flash: 'Free storage (flash)', flash_value: '{free} of {total} MB free',
      hostname: 'Device name (hostname)', hostname_save: 'Save name', hostname_saved: 'Saved. Other devices see the new name after a while.',
      err_hostname: 'Name: 1 to 32 characters, letters, digits and hyphen only, no hyphen at the start or end.',
      reboot: 'Reboot', confirm_reboot: 'Reboot the device now? The network is briefly down.', rebooting: 'The device is rebooting.',
      reset_title: 'Factory reset', reset_warning: 'Deletes ALL settings on this device (network, Wi-Fi, passwords). Afterwards the setup wizard starts. Create a backup first.',
      reset_password: 'Admin password to confirm', reset: 'Erase everything and reboot',
      confirm_reset: 'Really delete ALL settings? This cannot be undone.', reset_done: 'Reset. The device reboots and then shows the setup wizard.',
      reset_auth: 'The password is wrong.',
      log_title: 'System log', log_load: 'Load log', log_empty: 'The log is empty.',
      log_note: 'The latest lines. It may contain addresses and device names from your network: do not share it carelessly.',
    },
  },
  async render(root, { api, info }) {
    const board = await api.call('tppeak.system', 'get');
    const message = h('p', { role: 'status' });
    const run = async (fn) => { try { await fn(); } catch (e) { message.textContent = errorText(e); } };
    const mode = h('select', {}, ['ap', 'repeater'].map((m) => h('option', { value: m, selected: m === info.mode }, t(`system.mode_${m}`))));
    const oldPw = h('input', { type: 'password', autocomplete: 'current-password' });
    const newPw = h('input', { type: 'password', autocomplete: 'new-password' });
    const upSsid = h('input', { maxLength: 32, autocomplete: 'off' });
    const upKey = h('input', { type: 'password', maxLength: 63, autocomplete: 'new-password' });
    const upstream = h('div', { hidden: info.mode === 'repeater' || mode.value !== 'repeater' },
      upstreamPicker(api, upSsid, true), h('label', {}, t('setup.upstream_ssid'), upSsid), h('label', {}, t('setup.upstream_key'), upKey));
    mode.addEventListener('change', () => { upstream.hidden = mode.value !== 'repeater' || info.mode === 'repeater'; });
    const hostname = h('input', { value: board.hostname, maxLength: 32, autocomplete: 'off', spellcheck: false });
    const resetPw = h('input', { type: 'password', autocomplete: 'current-password' });
    const log = h('pre', { class: 'log', hidden: true });
    const mb = (kib) => (kib / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 });
    const row = (label, value) => value ? h('tr', {}, h('th', {}, label), h('td', {}, value)) : '';

    root.append(message,
      h('section', { class: 'tile' }, h('h2', {}, t('system.device')),
        h('table', {}, h('tbody', {},
          row(t('system.version'), board.version), row(t('system.model'), board.model), row(t('system.release'), board.release),
          row(t('system.kernel'), board.kernel),
          row(t('system.flash'), board.flash ? t('system.flash_value', { free: mb(board.flash.free), total: mb(board.flash.total) }) : '')))),
      h('section', { class: 'tile' },
        h('label', {}, t('system.hostname'), hostname),
        h('button', {
          onclick: () => run(async () => {
            if (!validHostname(hostname.value)) { message.textContent = t('system.err_hostname'); return; }
            await api.call('tppeak.system', 'set_hostname', { hostname: hostname.value });
            message.textContent = t('system.hostname_saved');
          }),
        }, t('system.hostname_save'))),
      h('section', { class: 'tile' },
        h('label', {}, t('system.mode'), mode), upstream,
        h('button', {
          onclick: () => run(async () => {
            if (mode.value === 'repeater' && info.mode !== 'repeater' && !(validSsid(upSsid.value) && validWifiKey(upKey.value))) { message.textContent = t('setup.err_upstream_key'); return; }
            if (mode.value === info.mode || !confirm(t('system.confirm'))) return;
            // Repeater braucht die Zugangsdaten des vorhandenen WLANs
            await api.call('tppeak', 'set_mode', { mode: mode.value, upstream_ssid: upSsid.value, upstream_key: upKey.value });
            upKey.value = '';
            info.mode = mode.value;
            message.textContent = t('system.switched');
          }),
        }, t('system.switch'))),
      h('section', { class: 'tile' }, h('label', {}, t('system.old'), oldPw), h('label', {}, t('system.new'), newPw),
        h('button', {
          onclick: () => run(async () => {
            if (!validAdminPassword(newPw.value)) { message.textContent = t('setup.err_admin'); return; }
            await api.call('tppeak', 'set_admin_password', { old: oldPw.value, new: newPw.value });
            oldPw.value = newPw.value = '';
            message.textContent = t('system.changed');
          }),
        }, t('system.change'))),
      h('section', { class: 'tile' }, h('h2', {}, t('system.log_title')),
        h('p', { class: 'hint' }, t('system.log_note')),
        h('button', {
          onclick: () => run(async () => {
            const { lines } = await api.call('tppeak.system', 'log');
            log.textContent = lines.length ? lines.join('\n') : t('system.log_empty');
            log.hidden = false;
          }),
        }, t('system.log_load')), log),
      h('section', { class: 'tile' },
        h('button', {
          onclick: () => run(async () => {
            if (!confirm(t('system.confirm_reboot'))) return;
            await api.call('tppeak.system', 'reboot');
            message.textContent = t('system.rebooting');
          }),
        }, t('system.reboot'))),
      h('section', { class: 'tile warn' }, h('h2', {}, t('system.reset_title')),
        h('p', {}, t('system.reset_warning')),
        h('label', {}, t('system.reset_password'), resetPw),
        h('button', {
          onclick: () => run(async () => {
            if (!resetPw.value || !confirm(t('system.confirm_reset'))) return;
            try {
              await api.call('tppeak.system', 'factory_reset', { password: resetPw.value });
              resetPw.value = '';
              message.textContent = t('system.reset_done');
            } catch (e) {
              if (e.code === 'auth') message.textContent = t('system.reset_auth');
              else throw e;
            }
          }),
        }, t('system.reset'))));
  },
};
