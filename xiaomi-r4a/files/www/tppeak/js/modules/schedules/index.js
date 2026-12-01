// Anforderung 13: Übersicht aller Zeitpläne. Nur Anzeige; geändert wird im jeweiligen Modul.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { decodeWindow, formatDays } from '../../core/schedule.js';

const BANDS = { '2g': '2,4 GHz', '5g': '5 GHz' };
const OWNER = { radio: 'radios', parental: 'parental' };

export default {
  id: 'schedules', req: 13, group: 'tools', status: 'basic',
  strings: {
    de: {
      title: 'Zeitpläne', intro: 'Alle Zeitpläne des Geräts auf einen Blick. Ändern kannst du sie im jeweiligen Bereich.',
      clock: 'Uhrzeit auf dem Gerät: {time}', refresh: 'Aktualisieren',
      not_synced: 'Die Uhrzeit wurde noch nicht über das Internet abgeglichen. Bis dahin schaltet kein Zeitplan.',
      radio: 'WLAN-Band {band}', parental: 'Kindersicherung: {name}', none: 'Es gibt noch keine Zeitpläne.',
      state_off: 'kein Zeitplan', state_wait: 'wartet', state_on: 'greift gerade', edit: 'Bearbeiten',
      radio_effect: 'In diesen Fenstern ist das Band aus.', parental_effect: 'In diesen Fenstern ist das Internet pausiert.',
      daily: 'täglich', next_day: 'bis zum Folgetag', no_windows: 'Keine Zeitfenster.',
    },
    en: {
      title: 'Schedules', intro: 'All schedules of this device at a glance. Change them in the respective section.',
      clock: 'Device time: {time}', refresh: 'Refresh',
      not_synced: 'The clock has not been synchronised over the internet yet. Until then no schedule switches anything.',
      radio: 'Wi-Fi band {band}', parental: 'Parental controls: {name}', none: 'There are no schedules yet.',
      state_off: 'no schedule', state_wait: 'waiting', state_on: 'active now', edit: 'Edit',
      radio_effect: 'The band is off during these windows.', parental_effect: 'The internet is paused during these windows.',
      daily: 'daily', next_day: 'into the next day', no_windows: 'No time windows.',
    },
  },
  async render(root, { api }) {
    const names = [1, 2, 3, 4, 5, 6, 7].map((n) => t(`windows.day${n}`));
    const describe = (text) => {
      const w = decodeWindow(text);
      if (!w) return text;
      const days = formatDays(w.days, names) ?? t('schedules.daily');
      return `${days}  ${w.from} – ${w.to}${w.to < w.from ? ` (${t('schedules.next_day')})` : ''}`;
    };
    const title = (e) => (e.kind === 'radio' ? t('schedules.radio', { band: BANDS[e.name] ?? e.name }) : t('schedules.parental', { name: e.name }));

    const holder = h('div');
    const message = h('p', { role: 'status' });
    const clock = h('p', { class: 'hint' });
    const draw = (data) => {
      clock.textContent = data.time ? t('schedules.clock', { time: data.time }) : '';
      holder.replaceChildren();
      if (!data.time_synced) holder.append(h('p', { class: 'warn', role: 'alert' }, t('schedules.not_synced')));
      if (!data.entries.length) holder.append(h('p', {}, t('schedules.none')));
      for (const e of data.entries) {
        const state = !e.enabled ? 'off' : e.active ? 'on' : 'wait';
        holder.append(h('section', { class: 'tile' },
          h('h3', {}, title(e), ' ', h('span', { class: 'badge' }, t(`schedules.state_${state}`))),
          e.windows.length
            ? [h('p', { class: 'hint' }, t(`schedules.${e.kind}_effect`)), h('ul', {}, e.windows.map((w) => h('li', {}, describe(w))))]
            : h('p', { class: 'hint' }, t('schedules.no_windows')),
          h('a', { href: `#/${OWNER[e.kind]}` }, t('schedules.edit'))));
      }
    };
    const load = async () => {
      try { draw(await api.call('tppeak.schedules', 'get')); message.textContent = ''; } catch (e) { message.textContent = errorText(e); }
    };
    root.append(h('p', {}, t('schedules.intro')), clock, message, holder,
      h('button', { type: 'button', onclick: load }, t('schedules.refresh')));
    await load();
  },
};
