// Editor für Zeitfenster ("12345 23:00-06:00"), gemeinsam für WLAN-Bänder und Kindersicherung.
// Texte stehen im Namensraum "windows" (js/i18n/windows.js).
import { h } from './dom.js';
import { t } from './i18n.js';
import { decodeWindow, encodeWindow } from './schedule.js';

/**
 * windows: bestehende Fenster als Text; max: höchste Anzahl.
 * Ergebnis: { element, read() } mit read() = Liste der Texte oder null, wenn ein Fenster ungültig ist.
 */
export function windowEditor({ windows = [], max = 4, firstLabel = 'windows.from', secondLabel = 'windows.to' }) {
  const container = h('div');
  const rows = new Set();
  const add = h('button', { type: 'button', onclick: () => addWindow({ days: [1, 2, 3, 4, 5, 6, 7], from: '22:00', to: '07:00' }) }, t('windows.add'));

  function addWindow(value) {
    const from = h('input', { type: 'time', value: value.from, required: true });
    const to = h('input', { type: 'time', value: value.to, required: true });
    const overnight = h('span', { class: 'hint' });
    const update = () => { overnight.textContent = from.value && to.value && to.value < from.value ? t('windows.next_day') : ''; };
    from.addEventListener('input', update);
    to.addEventListener('input', update);
    const boxes = [1, 2, 3, 4, 5, 6, 7].map((n) => h('input', { type: 'checkbox', value: String(n), checked: value.days.includes(n) }));
    const entry = { read: () => encodeWindow({ days: boxes.filter((b) => b.checked).map((b) => Number(b.value)), from: from.value, to: to.value }) };
    const element = h('div', { class: 'window' },
      h('div', { class: 'row' }, h('label', {}, t(firstLabel), from), h('label', {}, t(secondLabel), to), overnight,
        h('button', { type: 'button', onclick: () => { rows.delete(entry); element.remove(); add.disabled = false; } }, t('windows.remove'))),
      h('div', { class: 'row days', role: 'group', 'aria-label': t('windows.days') },
        boxes.map((box, i) => h('label', { class: 'day' }, box, h('span', {}, t(`windows.day${i + 1}`))))));
    update();
    rows.add(entry);
    container.append(element);
    add.disabled = rows.size >= max;
  }
  windows.map(decodeWindow).filter(Boolean).forEach(addWindow);

  return {
    element: h('div', {}, container, add),
    read() {
      const encoded = [...rows].map((r) => r.read());
      return encoded.includes(null) ? null : encoded;
    },
  };
}
