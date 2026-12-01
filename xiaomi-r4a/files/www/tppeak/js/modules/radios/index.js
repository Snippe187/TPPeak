// Anforderung 4: WLAN-Bänder einzeln schalten, von Hand und nach Zeitplan.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { windowEditor } from '../../core/windows.js';

const BANDS = { '2g': '2,4 GHz', '5g': '5 GHz' };
const MAX_WINDOWS = 4;

export default {
  id: 'radios', req: 4, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'WLAN-Bänder', on: 'an', off: 'aus', turn_on: 'Einschalten', turn_off: 'Ausschalten',
      confirm_off: '{band} ausschalten? Geräte auf diesem Band werden getrennt, auch das Gastnetz darauf.',
      confirm_last: 'Das ist das letzte aktive Band. Danach ist das Gerät nur noch per Kabel erreichbar. Trotzdem ausschalten?',
      applied: 'Gespeichert. Das WLAN wird neu geladen.', none: 'Keine Funkmodule gefunden.',
      schedule: 'Zeitplan', schedule_use: 'Zeitplan verwenden', schedule_help: 'In diesen Zeitfenstern ist das Band AUS.',
      save: 'Zeitplan speichern', saved: 'Zeitplan gespeichert.',
      holding: 'gerade durch den Zeitplan aus',
      channel: 'Funkkanal', channel_auto: 'automatisch', channel_saved: 'Kanal gespeichert. Das WLAN wird neu geladen.',
      channel_help: 'Nur Kanäle ohne Radarpause (DFS) und ohne Länderbeschränkung stehen zur Auswahl. Bei Mesh und Roaming sollten alle Geräte auf demselben Kanal sein.',
      err_window: 'Jedes Zeitfenster braucht mindestens einen Tag und zwei verschiedene Uhrzeiten.',
      err_empty: 'Zum Einschalten des Zeitplans braucht es mindestens ein Zeitfenster.',
      confirm_all: 'Beide Bänder haben jetzt einen Zeitplan. Überschneiden sich die Fenster, ist das Gerät in dieser Zeit nur per Kabel erreichbar. Speichern?',
      clock: 'Uhrzeit auf dem Gerät: {time}', zone: 'Zeitzone', zone_saved: 'Zeitzone gespeichert.',
      not_synced: 'Die Uhrzeit wurde noch nicht über das Internet abgeglichen. Bis dahin schaltet der Zeitplan nichts. Ein durch den Zeitplan ausgeschaltetes Band bleibt so lange aus.',
    },
    en: {
      title: 'Wi-Fi bands', on: 'on', off: 'off', turn_on: 'Turn on', turn_off: 'Turn off',
      confirm_off: 'Turn off {band}? Devices on this band are disconnected, including the guest network on it.',
      confirm_last: 'This is the last active band. Afterwards the device is reachable by cable only. Turn off anyway?',
      applied: 'Saved. Wi-Fi is reloading.', none: 'No radios found.',
      schedule: 'Schedule', schedule_use: 'Use schedule', schedule_help: 'The band is OFF during these windows.',
      save: 'Save schedule', saved: 'Schedule saved.',
      holding: 'currently off due to schedule',
      channel: 'Channel', channel_auto: 'automatic', channel_saved: 'Channel saved. Wi-Fi is reloading.',
      channel_help: 'Only channels without radar pause (DFS) and without country restrictions are offered. For mesh and roaming all devices should use the same channel.',
      err_window: 'Every window needs at least one day and two different times.',
      err_empty: 'The schedule needs at least one window.',
      confirm_all: 'Both bands now have a schedule. Where the windows overlap, the device is reachable by cable only. Save?',
      clock: 'Device time: {time}', zone: 'Time zone', zone_saved: 'Time zone saved.',
      not_synced: 'The clock has not been synchronised over the internet yet. Until then the schedule does nothing. A band switched off by the schedule stays off meanwhile.',
    },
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
      const use = h('input', { type: 'checkbox', checked: radio.schedule.enabled });
      const editor = windowEditor({ windows: radio.schedule.windows, max: MAX_WINDOWS });
      return h('details', { class: 'planner', open: radio.schedule.enabled },
        h('summary', {}, t('radios.schedule')),
        h('form', {
          onsubmit: async (event) => {
            event.preventDefault();
            const encoded = editor.read();
            if (encoded === null) { message.textContent = t('radios.err_window'); return; }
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
        editor.element,
        h('div', { class: 'row' }, h('button', { class: 'primary' }, t('radios.save')))));
    };

    const channelPicker = (radio) => (radio.channels?.length ? h('div', {},
      h('label', {}, t('radios.channel'), h('select', {
        onchange: async (e) => {
          try {
            await api.call('tppeak.radios', 'set_channel', { radio: radio.id, channel: e.target.value });
            message.textContent = t('radios.channel_saved');
            await load();
          } catch (err) { message.textContent = errorText(err); await load(); }
        },
      }, ['auto', ...radio.channels].map((c) => h('option', { value: c, selected: c === radio.channel }, c === 'auto' ? t('radios.channel_auto') : c)))),
      h('p', { class: 'hint' }, t('radios.channel_help'))) : '');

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
          channelPicker(r),
          planner(r))) : [h('p', {}, t('radios.none'))]),
        data.time_synced === false ? h('p', { class: 'tile warn' }, t('radios.not_synced')) : '',
        h('section', { class: 'tile' }, h('p', {}, t('radios.clock', { time: data.time || '–' })),
          h('label', {}, t('radios.zone'), zone)));
    }

    root.append(message, container);
    await load();
  },
};
