// Anforderungen 2 und 3: Admin-Passwort getrennt vom WLAN-Passwort, Betriebsart umschaltbar.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { validAdminPassword } from '../../core/validate.js';

export default {
  id: 'system', req: 3, group: 'tppeak', status: 'basic',
  strings: {
    de: {
      title: 'System', version: 'Version', mode: 'Betriebsart', mode_ap: 'Access Point', mode_router: 'Router',
      switch: 'Umschalten und neu starten', confirm: 'Betriebsart wirklich wechseln? Die Adresse des Geräts kann sich ändern.',
      switched: 'Betriebsart geändert. Das Gerät startet neu.',
      old: 'Aktuelles Passwort', new: 'Neues Admin-Passwort (mindestens 10 Zeichen)', change: 'Passwort ändern',
      changed: 'Passwort geändert. Das WLAN-Passwort bleibt unverändert.',
    },
    en: {
      title: 'System', version: 'Version', mode: 'Operating mode', mode_ap: 'Access point', mode_router: 'Router',
      switch: 'Switch and reboot', confirm: 'Really switch mode? The device address may change.',
      switched: 'Mode changed. The device is rebooting.',
      old: 'Current password', new: 'New admin password (at least 10 characters)', change: 'Change password',
      changed: 'Password changed. The Wi-Fi password is unchanged.',
    },
  },
  render(root, { api, info }) {
    const message = h('p', { role: 'status' });
    const run = async (fn) => { try { await fn(); } catch (e) { message.textContent = errorText(e); } };
    const mode = h('select', {}, ['ap', 'router'].map((m) => h('option', { value: m, selected: m === info.mode }, t(`system.mode_${m}`))));
    const oldPw = h('input', { type: 'password', autocomplete: 'current-password' });
    const newPw = h('input', { type: 'password', autocomplete: 'new-password' });
    root.append(message,
      h('section', { class: 'tile' }, h('p', {}, `${t('system.version')}: ${info.version}`),
        h('label', {}, t('system.mode'), mode),
        h('button', {
          onclick: () => run(async () => {
            if (mode.value === info.mode || !confirm(t('system.confirm'))) return;
            await api.call('tppeak', 'set_mode', { mode: mode.value });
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
        }, t('system.change'))));
  },
};
