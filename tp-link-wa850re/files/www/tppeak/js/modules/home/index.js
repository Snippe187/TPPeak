// Startseite: Auslastung mit Live-Diagrammen. Verlauf nur im Arbeitsspeicher des Browsers.
import { h } from '../../core/dom.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { lineChart } from '../../core/chart.js';
import { cpuPercent, memoryPercent, bitRate, niceMax, formatRate, formatDuration } from '../../core/metrics.js';

const INTERVAL = 2000;
const SAMPLES = 60;

// Außerhalb von render(), damit der Verlauf einen Seiten- oder Sprachwechsel überlebt.
const history = { cpu: [], memory: [], down: [], up: [] };
let previous = null;

function push(key, time, value) {
  history[key].push({ time, value });
  if (history[key].length > SAMPLES) history[key].shift();
}

export default {
  id: 'home', req: 0, group: 'overview', status: 'basic',
  strings: {
    de: {
      title: 'Startseite', cpu: 'CPU-Auslastung', memory: 'Arbeitsspeicher', down: 'Download (Uplink)',
      up: 'Upload (Uplink)', uptime: 'Laufzeit', load: 'Systemlast (1 / 5 / 15 min)', mode: 'Betriebsart',
      memory_free: '{free} von {total} MB frei', now: 'jetzt', ago: 'vor {s} s', table: 'Werte als Tabelle',
      no_port: 'Keine Verbindung zum Router gefunden.',
      note: 'Aktualisiert alle 2 Sekunden, solange die Seite sichtbar ist. Der Verlauf wird nicht gespeichert.',
    },
    en: {
      title: 'Home', cpu: 'CPU load', memory: 'Memory', down: 'Download (uplink)',
      up: 'Upload (uplink)', uptime: 'Uptime', load: 'Load average (1 / 5 / 15 min)', mode: 'Operating mode',
      memory_free: '{free} of {total} MB free', now: 'now', ago: '{s} s ago', table: 'Values as table',
      no_port: 'No uplink found.',
      note: 'Refreshes every 2 seconds while the page is visible. History is not stored.',
    },
  },
  render(root, { api, info }) {
    const locale = getLang();
    const ago = (s) => (s <= 0 ? t('home.now') : t('home.ago', { s }));
    const percent = (v) => `${Math.round(v)} %`;
    const rate = (v) => formatRate(v, locale);
    const chart = (key, format) => {
      const c = lineChart({ title: t(`home.${key}`), length: SAMPLES, format, ago });
      c.tableSummary.textContent = t('home.table');
      return c;
    };
    const charts = { cpu: chart('cpu', percent), memory: chart('memory', percent), down: chart('down', rate), up: chart('up', rate) };

    const fact = (label) => {
      const value = h('strong', { class: 'stat-value' }, '–');
      return { value, element: h('div', { class: 'tile stat' }, h('span', { class: 'hint' }, t(label)), value) };
    };
    const uptime = fact('home.uptime');
    const load = fact('home.load');
    const mode = fact('home.mode');
    mode.value.textContent = t(`system.mode_${info.mode}`);
    const memoryText = h('p', { class: 'hint' });
    charts.memory.element.append(memoryText);
    const message = h('p', { class: 'error', role: 'status' });

    const draw = () => {
      charts.cpu.update(history.cpu, 100);
      charts.memory.update(history.memory, 100);
      // Beide Richtungen mit eigener Skala, jede in ihrem eigenen Diagramm
      for (const key of ['down', 'up'])
        charts[key].update(history[key], niceMax(Math.max(0, ...history[key].map((s) => s.value ?? 0)), 1000));
    };

    root.append(message,
      h('div', { class: 'grid' }, uptime.element, load.element, mode.element),
      h('div', { class: 'chart-grid-layout' }, Object.values(charts).map((c) => c.element)),
      h('p', { class: 'hint' }, t('home.note')));
    draw();

    let timer = null;
    let stopped = false;
    const poll = async () => {
      if (document.hidden) { timer = setTimeout(poll, INTERVAL); return; }
      try {
        const now = await api.call('tppeak.status', 'get');
        if (stopped) return;
        const time = Date.now();
        const seconds = previous ? (time - previous.time) / 1000 : 0;
        // Nach einer langen Pause oder einem Neustart ergäbe die Differenz keinen Momentanwert
        const usable = previous && seconds < 10 && now.uptime >= previous.uptime;
        if (previous && !usable) for (const list of Object.values(history)) list.length = 0;
        push('memory', time, memoryPercent(now.memory));
        push('cpu', time, usable ? cpuPercent(previous.cpu, now.cpu) : null);
        push('down', time, usable && now.net && previous.net ? bitRate(previous.net.rx, now.net.rx, seconds) : null);
        push('up', time, usable && now.net && previous.net ? bitRate(previous.net.tx, now.net.tx, seconds) : null);
        previous = { ...now, time };

        uptime.value.textContent = formatDuration(now.uptime);
        load.value.textContent = now.load.join(' / ');
        memoryText.textContent = t('home.memory_free', {
          free: Math.round(now.memory.available / 1048576), total: Math.round(now.memory.total / 1048576),
        });
        message.textContent = now.net ? '' : t('home.no_port');
        draw();
      } catch (e) {
        if (stopped) return;
        if (e.code === 'auth') { api.logout(); dispatchEvent(new Event('hashchange')); return; }
        message.textContent = errorText(e);
      }
      if (!stopped) timer = setTimeout(poll, INTERVAL);
    };
    poll();

    return () => { stopped = true; clearTimeout(timer); };
  },
};
