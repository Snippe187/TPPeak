// Anforderung 4: WLAN-Bänder einzeln schalten, von Hand und nach Zeitplan.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { windowEditor } from '../../core/windows.js';
import { svg } from '../../core/svg.js';
import { layout, WIDTH, PLOT, strength } from '../../core/chanmap.js';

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
      scan: 'Umgebung scannen', scanning: 'Scan läuft, das dauert einige Sekunden …',
      scan_confirm: 'Der Scan sucht die WLANs der Nachbarn. Währenddessen kann das WLAN auf diesem Band einige Sekunden stocken. Jetzt scannen?',
      scan_result: 'Scan vom {date}: {n} fremde Netze gefunden.', scan_none: 'Keine fremden Netze gefunden.',
      scan_recommend: 'Empfehlung: Kanal {channel} (am wenigsten belegt).', scan_apply: 'Kanal übernehmen',
      scan_channel: 'Kanal', scan_networks: 'Netze', scan_signal: 'Stärkstes Signal', scan_dbm: '{n} dBm',
      scan_note: 'Es zählen nur Kanal und Signalstärke fremder Netze; Namen und Adressen der Nachbarn werden weder angezeigt noch gespeichert. Die Empfehlung ist eine Näherung (Überlappung bei 2,4 GHz berücksichtigt); die Umgebung ändert sich.',
      graph_title: 'Kanalgrafik', graph_label: 'Belegung der Funkkanäle: {n} fremde Netze, empfohlen Kanal {channel}', graph_table: 'Werte als Tabelle',
      graph_hint: 'Jeder Hügel ist ein fremdes Netz: je höher, desto stärker das Signal; bei 2,4 GHz belegt es mehrere Kanäle. Gelb hinterlegt: empfohlener Kanal, gestrichelt: dein aktueller Kanal.',
      graph_tip: 'Kanal {channel}, {signal} dBm',
      scan_err_unavailable: 'Das Image enthält die Scan-Funktion nicht (rpcd-mod-iwinfo).', scan_err_no_interface: 'Auf diesem Band läuft kein WLAN, das scannen könnte.',
      scan_err_scan_failed: 'Der Scan ist fehlgeschlagen.', scan_busy: 'Es läuft bereits ein Scan.', scan_radio_off: 'Das Band ist ausgeschaltet.',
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
      scan: 'Scan surroundings', scanning: 'Scanning, this takes a few seconds …',
      scan_confirm: 'The scan looks for your neighbours’ Wi-Fi networks. Wi-Fi on this band may stall for a few seconds meanwhile. Scan now?',
      scan_result: 'Scan from {date}: {n} foreign networks found.', scan_none: 'No foreign networks found.',
      scan_recommend: 'Recommendation: channel {channel} (least busy).', scan_apply: 'Use this channel',
      scan_channel: 'Channel', scan_networks: 'Networks', scan_signal: 'Strongest signal', scan_dbm: '{n} dBm',
      scan_note: 'Only channel and signal strength of foreign networks count; neighbours’ names and addresses are neither shown nor stored. The recommendation is an approximation (2.4 GHz overlap is considered); surroundings change.',
      graph_title: 'Channel graph', graph_label: 'Wi-Fi channel usage: {n} foreign networks, recommended channel {channel}', graph_table: 'Values as table',
      graph_hint: 'Each hill is a foreign network: the higher, the stronger the signal; on 2.4 GHz it occupies several channels. Yellow background: recommended channel, dashed: your current channel.',
      graph_tip: 'Channel {channel}, {signal} dBm',
      scan_err_unavailable: 'The image does not contain the scan function (rpcd-mod-iwinfo).', scan_err_no_interface: 'No Wi-Fi is running on this band that could scan.',
      scan_err_scan_failed: 'The scan failed.', scan_busy: 'A scan is already running.', scan_radio_off: 'The band is switched off.',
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

    // Kanalgrafik: ein Hügel je fremdem Netz (Höhe = Signalstärke), empfohlener Kanal gelb hinterlegt
    const graph = (r) => {
      const radio = data.radios.find((x) => x.id === r.radio) ?? { channels: [], channel: 'auto' };
      const g = layout({ band: r.band, allowed: radio.channels, aps: r.aps ?? [], recommended: r.recommended, current: radio.channel });
      const top = 6;
      const base = top + PLOT;
      const parts = [];
      if (g.recommended) parts.push(svg('rect', { class: 'cg-rec', x: g.recommended.x - g.recommended.half, y: top, width: g.recommended.half * 2, height: PLOT }));
      for (const f of [0.5, 1]) parts.push(svg('line', { class: 'cg-grid', x1: 0, x2: WIDTH, y1: base - f * (PLOT - 10), y2: base - f * (PLOT - 10) }));
      // Höhere Hügel zuerst, damit schwächere davor sichtbar bleiben
      for (const hump of [...g.humps].sort((a, b) => b.height - a.height)) {
        const x0 = hump.x - hump.half; const x1 = hump.x + hump.half;
        const y = base - hump.height; const inset = hump.half * 0.45;
        parts.push(svg('path', { class: 'cg-ap', fill: hump.color, stroke: hump.color, d: `M${x0},${base} L${x0 + inset},${y} L${x1 - inset},${y} L${x1},${base} Z` },
          svg('title', {}, t('radios.graph_tip', { channel: hump.channel, signal: hump.signal }))));
      }
      if (g.current) parts.push(svg('line', { class: 'cg-current', x1: g.current.x, x2: g.current.x, y1: top, y2: base }));
      parts.push(svg('line', { class: 'cg-axis-line', x1: 0, x2: WIDTH, y1: base, y2: base }));
      for (const a of g.axis) parts.push(svg('text', { class: `cg-label${a.allowed ? ' on' : ''}`, x: a.x, y: base + 16, 'text-anchor': 'middle' }, String(a.channel)));
      if (g.recommended) parts.push(svg('text', { class: 'cg-star', x: g.recommended.x, y: top + 12, 'text-anchor': 'middle' }, '★'));
      return h('figure', { class: 'chanmap' },
        svg('svg', { viewBox: `0 0 ${WIDTH} ${base + 24}`, role: 'img', 'aria-label': t('radios.graph_label', { n: r.total, channel: r.recommended ?? '–' }) }, ...parts),
        h('figcaption', { class: 'hint' }, t('radios.graph_hint')));
    };

    const channelPicker = (radio) => {
      if (!radio.channels?.length) return '';
      const box = h('div');
      let timer = null;
      const show = (state) => {
        const r = state?.result;
        if (state?.running) { box.replaceChildren(h('p', { class: 'hint' }, t('radios.scanning'))); return; }
        if (!r) { box.replaceChildren(); return; }
        if (r.error) { box.replaceChildren(h('p', { class: 'error', role: 'alert' }, t(`radios.scan_err_${r.error}`))); return; }
        const rows = [...new Set([...radio.channels, ...Object.keys(r.channels)])].sort((a, b) => a - b);
        box.replaceChildren(
          h('p', {}, r.total ? t('radios.scan_result', { date: new Date(r.time * 1000).toLocaleString(), n: r.total }) : t('radios.scan_none')),
          graph(r),
          h('details', {}, h('summary', {}, t('radios.graph_table')), h('table', {},
            h('thead', {}, h('tr', {}, ['scan_channel', 'scan_networks', 'scan_signal'].map((c) => h('th', {}, t(`radios.${c}`))))),
            h('tbody', {}, rows.map((c) => {
              const seen = r.channels[c];
              const mark = c === r.recommended;
              return h('tr', { class: mark ? 'recommended' : '' }, h('td', {}, mark ? `${c} ★` : c), h('td', {}, seen ? seen.count : 0),
                h('td', {}, seen ? t('radios.scan_dbm', { n: seen.strongest }) : '–'));
            })))),
          r.recommended ? h('div', { class: 'row' }, h('span', {}, t('radios.scan_recommend', { channel: r.recommended })),
            r.recommended !== radio.channel ? h('button', { type: 'button', onclick: async () => {
              try {
                await api.call('tppeak.radios', 'set_channel', { radio: radio.id, channel: r.recommended });
                message.textContent = t('radios.channel_saved');
                await load();
              } catch (err) { message.textContent = errorText(err); }
            } }, t('radios.scan_apply')) : '') : '',
          h('p', { class: 'hint' }, t('radios.scan_note')));
      };
      const poll = async () => {
        timer = null;
        let state = null;
        try { state = await api.call('tppeak.radios', 'scan_get', { radio: radio.id }); } catch { return; }
        show(state);
        if (state.running && box.isConnected) timer = setTimeout(poll, 2000);
      };
      const start = async () => {
        if (!confirm(t('radios.scan_confirm'))) return;
        try {
          await api.call('tppeak.radios', 'scan', { radio: radio.id });
          clearTimeout(timer);
          show({ running: true });
          timer = setTimeout(poll, 2000);
        } catch (e) { message.textContent = e.code === 'radio_off' ? t('radios.scan_radio_off') : e.code === 'busy' ? t('radios.scan_busy') : errorText(e); }
      };
      poll();
      return h('div', {},
        h('label', {}, t('radios.channel'), h('select', {
          onchange: async (e) => {
            try {
              await api.call('tppeak.radios', 'set_channel', { radio: radio.id, channel: e.target.value });
              message.textContent = t('radios.channel_saved');
              await load();
            } catch (err) { message.textContent = errorText(err); await load(); }
          },
        }, ['auto', ...radio.channels].map((c) => h('option', { value: c, selected: c === radio.channel }, c === 'auto' ? t('radios.channel_auto') : c)))),
        h('p', { class: 'hint' }, t('radios.channel_help')),
        h('button', { type: 'button', disabled: !radio.enabled, onclick: start }, t('radios.scan')), box);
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
