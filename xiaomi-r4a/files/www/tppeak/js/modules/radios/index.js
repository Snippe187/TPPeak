// Anforderung 4: WLAN-Bänder einzeln schalten, von Hand und nach Zeitplan.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { decodeWindow, encodeWindow } from '../../core/schedule.js';

const BANDS = { '2g': '2,4 GHz', '5g': '5 GHz' };
const MAX_WINDOWS = 4;
const days = (lang) => (lang === 'de' ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
const withDays = (lang, s) => ({ ...s, ...Object.fromEntries(days(lang).map((d, i) => [`day${i + 1}`, d])) });

export default {
  id: 'radios', req: 4, group: 'network', status: 'basic',
  strings: {
    de: withDays('de', {
      title: 'WLAN-Bänder', on: 'an', off: 'aus', turn_on: 'Einschalten', turn_off: 'Ausschalten',
      confirm_off: '{band} ausschalten? Geräte auf diesem Band werden getrennt, auch das Gastnetz darauf.',
      confirm_last: 'Das ist das letzte aktive Band. Danach ist das Gerät nur noch per Kabel erreichbar. Trotzdem ausschalten?',
      applied: 'Gespeichert. Das WLAN wird neu geladen.', none: 'Keine Funkmodule gefunden.',
      schedule: 'Zeitplan', schedule_use: 'Zeitplan verwenden', schedule_help: 'In diesen Zeitfenstern ist das Band AUS.',
      from: 'Aus ab', to: 'Wieder an um', days: 'Beginnt am', add: 'Zeitfenster hinzufügen', remove: 'Entfernen',
      next_day: 'bis zum Folgetag', save: 'Zeitplan speichern', saved: 'Zeitplan gespeichert.',
      holding: 'gerade durch den Zeitplan aus',
      err_window: 'Jedes Zeitfenster braucht mindestens einen Tag und zwei verschiedene Uhrzeiten.',
      err_empty: 'Zum Einschalten des Zeitplans braucht es mindestens ein Zeitfenster.',
      confirm_all: 'Beide Bänder haben jetzt einen Zeitplan. Überschneiden sich die Fenster, ist das Gerät in dieser Zeit nur per Kabel erreichbar. Speichern?',
      clock: 'Uhrzeit auf dem Gerät: {time}', zone: 'Zeitzone', zone_saved: 'Zeitzone gespeichert.',
      not_synced: 'Die Uhrzeit wurde noch nicht über das Internet abgeglichen. Bis dahin schaltet der Zeitplan nichts. Ein durch den Zeitplan ausgeschaltetes Band bleibt so lange aus.',
    }),
    en: withDays('en', {
      title: 'Wi-Fi bands', on: 'on', off: 'off', turn_on: 'Turn on', turn_off: 'Turn off',
      confirm_off: 'Turn off {band}? Devices on this band are disconnected, including the guest network on it.',
      confirm_last: 'This is the last active band. Afterwards the device is reachable by cable only. Turn off anyway?',
      applied: 'Saved. Wi-Fi is reloading.', none: 'No radios found.',
      schedule: 'Schedule', schedule_use: 'Use schedule', schedule_help: 'The band is OFF during these windows.',
      from: 'Off from', to: 'On again at', days: 'Starts on', add: 'Add window', remove: 'Remove',
      next_day: 'into the next day', save: 'Save schedule', saved: 'Schedule saved.',
      holding: 'currently off due to schedule',
      err_window: 'Every window needs at least one day and two different times.',
      err_empty: 'The schedule needs at least one window.',
      confirm_all: 'Both bands now have a schedule. Where the windows overlap, the device is reachable by cable only. Save?',
      clock: 'Device time: {time}', zone: 'Time zone', zone_saved: 'Time zone saved.',
      not_synced: 'The clock has not been synchronised over the internet yet. Until then the schedule does nothing. A band switched off by the schedule stays off meanwhile.',
    }),
  },
  async render(root, { api }) {
    const message = h('p', { class: 'hint', role: 'status' });
    const container = h('div', { class: 'radios' });
    let data = { radios: [] };

    const load = async () => {
      data = await api.call('tppeak.radios', 'get');
      draw();
    };
    const bandName = (r) => BANDS[r.band] ?? r.id;

    const toggle = async (radio, button) => {
      if (radio.enabled) {
        const last = data.radios.filter((r) => r.enabled).length === 1;
        if (!confirm(t(last ? 'radios.confirm_last' : 'radios.confirm_off', { band: bandName(radio) }))) return;
      }
      button.disabled = true;
      try {
        await api.call('tppeak.radios', 'set', { radio: radio.id, enabled: !radio.enabled });
        message.textContent = t('radios.applied');
        await load();
      } catch (e) { message.textContent = errorText(e); button.disabled = false; }
    };

    const planner = (radio) => {
      const windows = h('div');
      const use = h('input', { type: 'checkbox', checked: radio.schedule.enabled });
      const add = h('button', { type: 'button', onclick: () => addWindow({ days: [1, 2, 3, 4, 5, 6, 7], from: '23:00', to: '06:00' }) }, t('radios.add'));
      const rows = new Set();

      function addWindow(value) {
        const from = h('input', { type: 'time', value: value.from, required: true });
        const to = h('input', { type: 'time', value: value.to, required: true });
        const overnight = h('span', { class: 'hint' });
        const update = () => { overnight.textContent = from.value && to.value && to.value < from.value ? t('radios.next_day') : ''; };
        from.addEventListener('input', update);
        to.addEventListener('input', update);
        const boxes = [1, 2, 3, 4, 5, 6, 7].map((n) => h('input', { type: 'checkbox', value: String(n), checked: value.days.includes(n) }));
        const entry = { read: () => encodeWindow({ days: boxes.filter((b) => b.checked).map((b) => Number(b.value)), from: from.value, to: to.value }) };
        const element = h('div', { class: 'window' },
          h('div', { class: 'row' }, h('label', {}, t('radios.from'), from), h('label', {}, t('radios.to'), to), overnight,
            h('button', { type: 'button', onclick: () => { rows.delete(entry); element.remove(); add.disabled = false; } }, t('radios.remove'))),
          h('div', { class: 'row days', role: 'group', 'aria-label': t('radios.days') },
            boxes.map((box, i) => h('label', { class: 'day' }, box, h('span', {}, t(`radios.day${i + 1}`))))));
        update();
        rows.add(entry);
        windows.append(element);
        add.disabled = rows.size >= MAX_WINDOWS;
      }
      radio.schedule.windows.map(decodeWindow).filter(Boolean).forEach(addWindow);

      return h('details', { class: 'planner', open: radio.schedule.enabled },
        h('summary', {}, t('radios.schedule')),
        h('form', {
          onsubmit: async (event) => {
            event.preventDefault();
            const encoded = [...rows].map((r) => r.read());
            if (encoded.includes(null)) { message.textContent = t('radios.err_window'); return; }
            if (use.checked && encoded.length === 0) { message.textContent = t('radios.err_empty'); return; }
            const others = data.radios.filter((r) => r.id !== radio.id);
            if (use.checked && others.length && others.every((r) => r.schedule.enabled) && !confirm(t('radios.confirm_all'))) return;
            try {
              await api.call('tppeak.radios', 'set_schedule', { radio: radio.id, enabled: use.checked, windows: encoded });
              message.textContent = t('radios.saved');
              await load();
            } catch (e) { message.textContent = errorText(e); }
          },
        },
        h('p', { class: 'hint' }, t('radios.schedule_help')),
        h('label', { class: 'choice' }, use, h('span', {}, t('radios.schedule_use'))),
        windows,
        h('div', { class: 'row' }, add, h('button', { class: 'primary' }, t('radios.save')))));
    };

    function draw() {
      const zone = h('select', {
        onchange: async (e) => {
          try {
            await api.call('tppeak.radios', 'set_timezone', { zone: e.target.value });
            message.textContent = t('radios.zone_saved');
            await load();
          } catch (err) { message.textContent = errorText(err); }
        },
      }, (data.zones ?? []).map((z) => h('option', { value: z, selected: z === data.zone }, z)));

      container.replaceChildren(
        ...(data.radios.length ? data.radios.map((r) => h('section', { class: 'tile' },
          h('div', { class: 'row radio-head' },
            h('h2', {}, bandName(r)),
            h('span', { class: `badge${r.enabled ? ' tag-allow' : ''}` }, t(r.enabled ? 'radios.on' : 'radios.off')),
            r.schedule.holding && !r.enabled && h('span', { class: 'hint' }, t('radios.holding')),
            h('button', { class: r.enabled ? '' : 'primary', onclick: (e) => toggle(r, e.target) },
              t(r.enabled ? 'radios.turn_off' : 'radios.turn_on'))),
          planner(r))) : [h('p', {}, t('radios.none'))]),
        data.time_synced === false ? h('p', { class: 'tile warn' }, t('radios.not_synced')) : '',
        h('section', { class: 'tile' }, h('p', {}, t('radios.clock', { time: data.time || '–' })),
          h('label', {}, t('radios.zone'), zone)));
    }

    root.append(message, container);
    await load();
  },
};
