// Anforderung 15: Geschwindigkeitstest. Gegenstelle fest (Cloudflare); Ergebnisse nur im Arbeitsspeicher des Geräts.
import { h } from '../../core/dom.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { formatRate } from '../../core/metrics.js';

export default {
  id: 'speedtest', req: 15, group: 'tools', status: 'basic',
  strings: {
    de: {
      title: 'Speedtest', intro: 'Misst Download, Upload und Antwortzeit deines Internetanschlusses von diesem Gerät aus.',
      start: 'Test starten', running: 'Der Test läuft, das dauert etwa eine halbe Minute …',
      traffic: 'Der Test belastet die Leitung voll und überträgt bis zu {down} MB Download und {up} MB Upload. Währenddessen wird das Internet im Heimnetz langsamer. Bei begrenztem Datenvolumen (Mobilfunk) besser nicht starten.',
      privacy: 'Gegenstelle: {server}. Dorthin gehen Test-Daten und die Adresse deines Anschlusses, sonst nichts. Der Test startet nie von selbst.',
      down: 'Download', up: 'Upload', latency: 'Antwortzeit', never: 'Noch kein Test gelaufen.',
      failed: 'Der Test ist fehlgeschlagen. Ist das Gerät mit dem Internet verbunden?', none: '–',
      history: 'Frühere Tests (bis zu {n}, gehen beim Neustart verloren)', time: 'Zeit', ms: '{n} ms',
      busy: 'Es läuft bereits ein Test.',
    },
    en: {
      title: 'Speed test', intro: 'Measures download, upload and response time of your internet connection from this device.',
      start: 'Start test', running: 'The test is running, this takes about half a minute …',
      traffic: 'The test loads the line fully and transfers up to {down} MB download and {up} MB upload. Internet in your home network is slower meanwhile. Do not start it on a limited data plan (mobile).',
      privacy: 'Counterpart: {server}. It receives test data and your connection’s address, nothing else. The test never starts on its own.',
      down: 'Download', up: 'Upload', latency: 'Response time', never: 'No test has run yet.',
      failed: 'The test failed. Is the device connected to the internet?', none: '–',
      history: 'Earlier tests (up to {n}, lost on reboot)', time: 'Time', ms: '{n} ms',
      busy: 'A test is already running.',
    },
  },
  async render(root, { api }) {
    const locale = getLang();
    let data = await api.call('tppeak.speedtest', 'get');
    let timer = null;
    const message = h('p', { role: 'status' });
    const start = h('button', { type: 'button', onclick: () => begin() }, t('speedtest.start'));
    const latest = h('div');
    const history = h('div');

    const rate = (kbit) => (kbit == null ? t('speedtest.none') : formatRate(kbit * 1000, locale));
    const ms = (v) => (v == null ? t('speedtest.none') : t('speedtest.ms', { n: v.toLocaleString(locale) }));

    const draw = () => {
      start.disabled = data.running;
      message.textContent = data.running ? t('speedtest.running') : '';
      const results = [...data.results].reverse();
      const last = results[0];
      latest.replaceChildren(!last
        ? h('p', {}, t('speedtest.never'))
        : h('div', {},
          h('div', { class: 'stats' },
            h('div', {}, h('span', { class: 'hint' }, t('speedtest.down')), h('strong', { class: 'big' }, rate(last.down))),
            h('div', {}, h('span', { class: 'hint' }, t('speedtest.up')), h('strong', { class: 'big' }, rate(last.up))),
            h('div', {}, h('span', { class: 'hint' }, t('speedtest.latency')), h('strong', { class: 'big' }, ms(last.latency)))),
          last.error && !data.running ? h('p', { class: 'error', role: 'alert' }, t('speedtest.failed')) : ''));
      history.replaceChildren(results.length > 1 ? h('div', {},
        h('h3', { class: 'section-title' }, t('speedtest.history', { n: data.max_history })),
        h('table', {},
          h('thead', {}, h('tr', {}, [t('speedtest.time'), t('speedtest.down'), t('speedtest.up'), t('speedtest.latency')].map((c) => h('th', {}, c)))),
          h('tbody', {}, results.map((r) => h('tr', {},
            h('td', {}, new Date(r.time * 1000).toLocaleString(locale)), h('td', {}, rate(r.down)), h('td', {}, rate(r.up)), h('td', {}, ms(r.latency))))))) : '');
    };
    const refresh = async () => {
      timer = null;
      try { data = await api.call('tppeak.speedtest', 'get'); draw(); } catch { /* beim nächsten Mal wieder */ }
      if (data.running && root.isConnected) timer = setTimeout(refresh, 3000);
    };
    const begin = async () => {
      try {
        const res = await api.call('tppeak.speedtest', 'start');
        if (res.error === 'busy') message.textContent = t('speedtest.busy');
        data.running = true;
        draw();
        clearTimeout(timer);
        timer = setTimeout(refresh, 3000);
      } catch (e) { message.textContent = errorText(e); }
    };

    root.append(
      h('section', { class: 'tile' },
        h('p', {}, t('speedtest.intro')), start, message, latest,
        h('p', { class: 'hint' }, t('speedtest.traffic', { down: data.max_down_mb, up: data.max_up_mb })),
        h('p', { class: 'hint' }, t('speedtest.privacy', { server: data.server }))),
      history);
    draw();
    if (data.running) timer = setTimeout(refresh, 3000);
  },
};
