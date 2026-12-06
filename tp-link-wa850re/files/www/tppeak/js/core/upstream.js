// Auswahl des Haupt-WLANs (Repeater): sucht Netze in der Umgebung, Auswahl füllt das Namensfeld.
import { h } from './dom.js';
import { t } from './i18n.js';
import { errorText } from './errors.js';

// Vor der Einrichtung gibt es keine Anmeldung: dann die Methode `scan`, danach `scan_admin`.
export function upstreamPicker(api, input, configured) {
  const list = h('select', { hidden: true, 'aria-label': t('core.upstream_pick') });
  const message = h('p', { class: 'hint', role: 'status' });
  const button = h('button', { type: 'button' }, t('core.upstream_scan'));
  list.addEventListener('change', () => {
    if (!list.value) return;
    input.value = list.value;
    input.dispatchEvent(new Event('input'));
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    message.textContent = t('core.upstream_scanning');
    try {
      const { networks = [] } = await api.call('tppeak.upstream', configured ? 'scan_admin' : 'scan');
      list.replaceChildren(h('option', { value: '' }, t('core.upstream_pick')),
        ...networks.map((n) => h('option', { value: n.ssid }, `${n.ssid} (${n.signal} dBm, ${t('core.channel')} ${n.channel}${n.encrypted ? '' : `, ${t('core.upstream_open')}`})`)));
      list.hidden = networks.length === 0;
      message.textContent = networks.length ? '' : t('core.upstream_none');
    } catch (e) {
      message.textContent = errorText(e);
    } finally {
      button.disabled = false;
    }
  });
  return h('div', {}, button, list, message);
}
