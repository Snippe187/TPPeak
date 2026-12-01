// Anforderung 4: WLAN-Bänder einzeln schalten. Der Zeitplan folgt mit dem Modul "schedules".
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

const BANDS = { '2g': '2,4 GHz', '5g': '5 GHz' };

export default {
  id: 'radios', req: 4, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'WLAN-Bänder', on: 'an', off: 'aus', turn_on: 'Einschalten', turn_off: 'Ausschalten',
      confirm_off: '{band} ausschalten? Geräte auf diesem Band werden getrennt, auch das Gastnetz darauf.',
      confirm_last: 'Das ist das letzte aktive Band. Danach ist das Gerät nur noch per Kabel erreichbar. Trotzdem ausschalten?',
      applied: 'Gespeichert. Das WLAN wird neu geladen.', none: 'Keine Funkmodule gefunden.',
      schedule_planned: 'Zeitplan je Band folgt.',
    },
    en: {
      title: 'Wi-Fi bands', on: 'on', off: 'off', turn_on: 'Turn on', turn_off: 'Turn off',
      confirm_off: 'Turn off {band}? Devices on this band are disconnected, including the guest network on it.',
      confirm_last: 'This is the last active band. Afterwards the device is reachable by cable only. Turn off anyway?',
      applied: 'Saved. Wi-Fi is reloading.', none: 'No radios found.',
      schedule_planned: 'Per-band schedule to follow.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { class: 'hint', role: 'status' });
    const list = h('div', { class: 'grid' });
    let radios = [];

    const toggle = async (radio, button) => {
      const band = BANDS[radio.band] ?? radio.id;
      if (radio.enabled) {
        const last = radios.filter((r) => r.enabled).length === 1;
        if (!confirm(t(last ? 'radios.confirm_last' : 'radios.confirm_off', { band }))) return;
      }
      button.disabled = true;
      try {
        await api.call('tppeak.radios', 'set', { radio: radio.id, enabled: !radio.enabled });
        radio.enabled = !radio.enabled;
        message.textContent = t('radios.applied');
      } catch (e) { message.textContent = errorText(e); }
      draw();
    };

    const draw = () => list.replaceChildren(...(radios.length ? radios.map((r) => h('section', { class: 'tile' },
      h('h2', {}, BANDS[r.band] ?? r.id),
      h('p', {}, h('span', { class: 'badge' }, t(r.enabled ? 'radios.on' : 'radios.off'))),
      h('button', { class: r.enabled ? '' : 'primary', onclick: (e) => toggle(r, e.target) },
        t(r.enabled ? 'radios.turn_off' : 'radios.turn_on')))) : [h('p', {}, t('radios.none'))]));

    root.append(message, list, h('p', { class: 'hint' }, t('radios.schedule_planned')));
    radios = (await api.call('tppeak.radios', 'get')).radios ?? [];
    draw();
  },
};
