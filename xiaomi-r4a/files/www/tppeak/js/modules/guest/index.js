// Anforderung 5: Gastnetz. Vorerst nur im Router-Modus.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { validSsid, validWifiKey } from '../../core/validate.js';

export default {
  id: 'guest', req: 5, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'Gastnetz', state: 'Zustand', on: 'an', off: 'aus', ssid: 'Name des Gastnetzes',
      key: 'Gast-Passwort (8–63 Zeichen)', key_keep: 'leer lassen = gespeichertes behalten',
      save: 'Einschalten bzw. speichern', turn_off: 'Gastnetz ausschalten',
      applied: 'Gespeichert. Das Netz wird neu geladen, die Verbindung kann kurz abbrechen.',
      ap_mode: 'Im Access-Point-Modus gibt es noch kein Gastnetz. Dafür ist ein eigenes Konzept mit dem vorgeschalteten Router nötig.',
      isolation: 'Gäste sollen nur ins Internet kommen (IPv4), nicht ins LAN, auf diese Oberfläche oder in private Netze hinter dem WAN-Port. Gäste auf verschiedenen Bändern können sich eventuell gegenseitig sehen.',
      rejected: 'Abgelehnt: Name und Passwort müssen sich vom Hauptnetz unterscheiden, das Passwort auch vom Admin-Passwort.',
      err_ssid: 'Name: 1 bis 32 Byte.', err_key: 'Passwort: 8 bis 63 ASCII-Zeichen.',
    },
    en: {
      title: 'Guest network', state: 'State', on: 'on', off: 'off', ssid: 'Guest network name',
      key: 'Guest password (8–63 characters)', key_keep: 'leave empty = keep stored one',
      save: 'Enable / save', turn_off: 'Turn off guest network',
      applied: 'Saved. The network is reloading, the connection may drop briefly.',
      ap_mode: 'There is no guest network in access point mode yet. It needs its own concept together with the upstream router.',
      isolation: 'Guests are meant to reach the internet only (IPv4), not the LAN, this UI or private networks behind the WAN port. Guests on different bands may be able to see each other.',
      rejected: 'Rejected: name and password must differ from the main network, and the password also from the admin password.',
      err_ssid: 'Name: 1 to 32 bytes.', err_key: 'Password: 8 to 63 ASCII characters.',
    },
  },
  async render(root, { api }) {
    const guest = await api.call('tppeak.guest', 'get');
    if (!guest.available) {
      root.append(h('p', { class: 'tile warn' }, t('guest.ap_mode')));
      return;
    }
    const message = h('p', { role: 'status' });
    const badge = h('span', { class: 'badge' });
    const ssid = h('input', { value: guest.ssid, maxLength: 32, autocomplete: 'off' });
    const key = h('input', { type: 'password', maxLength: 63, autocomplete: 'new-password' });
    const off = h('button', { type: 'button', onclick: () => send(false) }, t('guest.turn_off'));

    const draw = () => {
      badge.textContent = t(guest.enabled ? 'guest.on' : 'guest.off');
      off.disabled = !guest.enabled;
      key.placeholder = guest.has_key ? t('guest.key_keep') : '';
    };
    const send = async (enabled) => {
      if (enabled) {
        if (!validSsid(ssid.value)) { message.textContent = t('guest.err_ssid'); return; }
        if (!(guest.has_key && key.value === '') && !validWifiKey(key.value)) {
          message.textContent = t('guest.err_key');
          return;
        }
      }
      try {
        await api.call('tppeak.guest', 'set', { enabled, ssid: ssid.value, key: key.value });
        guest.enabled = enabled;
        if (enabled) { guest.has_key = true; key.value = ''; }
        message.textContent = t('guest.applied');
      } catch (e) {
        message.textContent = e.code === 'invalid' ? t('guest.rejected') : errorText(e);
      }
      draw();
    };

    root.append(message, h('form', { class: 'tile', onsubmit: (e) => { e.preventDefault(); send(true); } },
      h('p', {}, `${t('guest.state')}: `, badge),
      h('label', {}, t('guest.ssid'), ssid),
      h('label', {}, t('guest.key'), key),
      h('div', { class: 'row' }, h('button', { class: 'primary' }, t('guest.save')), off)),
    h('p', { class: 'hint' }, t('guest.isolation')));
    draw();
  },
};
