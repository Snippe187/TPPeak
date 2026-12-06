// Anforderung 5: Gastnetz in beiden Betriebsarten.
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
      repeater_off: 'Im Repeater-Modus gibt es kein Gastnetz. Wechsle dafür in den Access-Point-Modus.',
      ap_mode: 'Access-Point-Modus: Die Gäste bekommen ein eigenes Netz auf diesem Gerät und gehen per NAT über deinen Router ins Internet. Die Trennung vom Heimnetz hängt allein an den Firewall-Regeln dieses Geräts. Vor der Nutzung mit echten Gästen testen.',
      confirm_ap: 'Gastnetz im Access-Point-Modus einschalten? Dabei werden Firewall und DHCP (nur für Gäste) auf diesem Gerät gestartet. Teste danach, dass Gäste keine Geräte im Heimnetz erreichen.',
      subnet_clash: 'Nicht möglich: Dein Heimnetz nutzt denselben Adressbereich wie das Gastnetz (192.168.3.x).',
      isolation: 'Gäste sollen nur ins Internet kommen (IPv4), nicht ins LAN, auf diese Oberfläche oder in andere private Netze. Gäste teilen sich das 2,4-GHz-Band mit deinem Netz.',
      rejected: 'Abgelehnt: Name und Passwort müssen sich vom Hauptnetz unterscheiden, das Passwort auch vom Admin-Passwort.',
      err_ssid: 'Name: 1 bis 32 Byte.', err_key: 'Passwort: 8 bis 63 ASCII-Zeichen.',
    },
    en: {
      title: 'Guest network', state: 'State', on: 'on', off: 'off', ssid: 'Guest network name',
      key: 'Guest password (8–63 characters)', key_keep: 'leave empty = keep stored one',
      save: 'Enable / save', turn_off: 'Turn off guest network',
      applied: 'Saved. The network is reloading, the connection may drop briefly.',
      repeater_off: 'There is no guest network in repeater mode. Switch to access point mode for it.',
      ap_mode: 'Access point mode: guests get their own network on this device and reach the internet through your router via NAT. Separation from the home network relies solely on this device’s firewall rules. Test before using it with real guests.',
      confirm_ap: 'Enable the guest network in access point mode? This starts the firewall and DHCP (guests only) on this device. Afterwards, test that guests cannot reach devices in your home network.',
      subnet_clash: 'Not possible: your home network uses the same address range as the guest network (192.168.3.x).',
      isolation: 'Guests are meant to reach the internet only (IPv4), not the LAN, this UI or other private networks. Guests share the 2.4 GHz band with your network.',
      rejected: 'Rejected: name and password must differ from the main network, and the password also from the admin password.',
      err_ssid: 'Name: 1 to 32 bytes.', err_key: 'Password: 8 to 63 ASCII characters.',
    },
  },
  async render(root, { api }) {
    const guest = await api.call('tppeak.guest', 'get');
    const apMode = guest.mode === 'ap';
    if (guest.mode === 'repeater') { root.append(h('p', { class: 'tile warn' }, t('guest.repeater_off'))); return; }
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
        if (apMode && !guest.enabled && !confirm(t('guest.confirm_ap'))) return;
      }
      try {
        await api.call('tppeak.guest', 'set', { enabled, ssid: ssid.value, key: key.value });
        guest.enabled = enabled;
        if (enabled) { guest.has_key = true; key.value = ''; }
        message.textContent = t('guest.applied');
      } catch (e) {
        if (e.code === 'subnet_clash') message.textContent = t('guest.subnet_clash');
        else message.textContent = e.code === 'invalid' ? t('guest.rejected') : errorText(e);
      }
      draw();
    };

    root.append(apMode ? h('p', { class: 'tile warn' }, t('guest.ap_mode')) : '', message, h('form', { class: 'tile', onsubmit: (e) => { e.preventDefault(); send(true); } },
      h('p', {}, `${t('guest.state')}: `, badge),
      h('label', {}, t('guest.ssid'), ssid),
      h('label', {}, t('guest.key'), key),
      h('div', { class: 'row' }, h('button', { class: 'primary' }, t('guest.save')), off)),
    h('p', { class: 'hint' }, t('guest.isolation')));
    draw();
  },
};
