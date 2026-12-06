// Anforderung 12: Live-Netzwerkkarte als Grafik. Daten stammen aus der Geräteliste und dem Status.
import { h } from '../../core/dom.js';
import { svg } from '../../core/svg.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { groupDevices, layout, NODE } from '../../core/netmap.js';
import { bitRate, formatRate } from '../../core/metrics.js';

const INTERVAL = 5000;
const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export default {
  id: 'netmap', req: 12, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'Netzwerkkarte', internet: 'Internet', repeater: 'Router (WLAN)', router: 'Router', unnamed: 'Unbenanntes Gerät',
      lan: 'Kabel', '2g': '2,4 GHz', guest: 'Gäste', more: '+ {n} weitere',
      show_offline: 'Auch Offline-Geräte zeigen', empty: 'Keine Geräte gefunden.',
      legend_online: 'online', legend_offline: 'offline', legend_block: 'gesperrt', legend_allow: 'Whitelist',
      select: 'Gerät anklicken für Details', details: 'Details', address: 'Adresse', connection: 'Verbindung',
      rule: 'Regel', rule_none: 'keine', rule_allow: 'Whitelist', rule_block: 'gesperrt', to_devices: 'Zur Geräteliste',
      as_list: 'Als Liste', note: 'Aktualisiert alle 5 Sekunden. Kabelgeräte erscheinen nur, wenn sie mit diesem Gerät sprechen (im Access-Point-Modus nicht immer).',
      link_label: 'Verbindung zum Internet: Download {down}, Upload {up}',
    },
    en: {
      title: 'Network map', internet: 'Internet', repeater: 'Router (Wi-Fi)', router: 'Router', unnamed: 'Unnamed device',
      lan: 'Cable', '2g': '2.4 GHz', guest: 'Guests', more: '+ {n} more',
      show_offline: 'Also show offline devices', empty: 'No devices found.',
      legend_online: 'online', legend_offline: 'offline', legend_block: 'blocked', legend_allow: 'whitelist',
      select: 'Click a device for details', details: 'Details', address: 'Address', connection: 'Connection',
      rule: 'Rule', rule_none: 'none', rule_allow: 'whitelist', rule_block: 'blocked', to_devices: 'Go to device list',
      as_list: 'As list', note: 'Refreshes every 5 seconds. Wired devices only appear when they talk to this device (not always in access point mode).',
      link_label: 'Internet link: download {down}, upload {up}',
    },
  },
  render(root, { api }) {
    const locale = getLang();
    const label = (d) => d.alias || d.hostname || t('netmap.unnamed');
    const rate = (v) => (v === null ? '–' : formatRate(v, locale));
    let data = { devices: [], mode: 'ap' };
    let traffic = { down: null, up: null };
    let previous = null;
    let selected = null;
    let showOffline = false;
    let stopped = false;
    let timer = null;

    const message = h('p', { class: 'error', role: 'status' });
    const holder = h('div', { class: 'netmap' });
    const details = h('div', { class: 'tile netmap-details' }, h('p', { class: 'hint' }, t('netmap.select')));
    const listBody = h('tbody');
    const offlineBox = h('input', { type: 'checkbox', onchange: (e) => { showOffline = e.target.checked; draw(); } });
    let width = 0;

    const stateClass = (d) => `${d.online ? 'online' : 'offline'}${d.policy === 'block' ? ' block' : ''}${d.policy === 'allow' ? ' allow' : ''}`;

    const showDetails = (d) => {
      selected = d.mac;
      details.replaceChildren(
        h('h2', {}, label(d)),
        h('p', {}, `${t('netmap.address')}: ${[d.ip, d.mac].filter(Boolean).join(' · ')}`),
        h('p', {}, `${t('netmap.connection')}: ${t(`netmap.${d.guest ? 'guest' : (d.link || 'lan')}`)} · ${t(d.online ? 'netmap.legend_online' : 'netmap.legend_offline')}`),
        h('p', {}, `${t('netmap.rule')}: ${t(`netmap.rule_${d.policy ?? 'none'}`)}`),
        h('a', { href: '#/devices' }, t('netmap.to_devices')));
      draw();
    };

    const node = (x, y, w, hgt, text, extra = {}) => svg('g', { class: `nm-node ${extra.class ?? ''}`, ...extra.attributes },
      svg('rect', { x: x - w / 2, y: y - hgt / 2, width: w, height: hgt, rx: 10 }),
      svg('text', { x, y: y + 5, 'text-anchor': 'middle' }, text));

    const draw = () => {
      const groups = groupDevices(data.devices, label, showOffline);
      const plan = layout(groups, width);
      const kids = [];
      // Linien zuerst, damit die Knoten darüber liegen
      const flowing = (traffic.down ?? 0) + (traffic.up ?? 0) > 0;
      kids.push(svg('line', { class: `nm-link nm-uplink${flowing ? ' flow' : ''}`, x1: plan.uplink.x, y1: plan.uplink.y + 16, x2: plan.center.x, y2: plan.center.y - 18 }));
      for (const g of plan.groups) {
        kids.push(svg('line', { class: 'nm-link', x1: plan.center.x, y1: plan.center.y + 18, x2: g.x, y2: g.y - NODE.groupHeight / 2 }));
        const last = g.devices.at(-1);
        if (last) kids.push(svg('line', { class: 'nm-link', x1: g.x, y1: g.y + NODE.groupHeight / 2, x2: g.x, y2: last.y }));
      }
      kids.push(node(plan.uplink.x, plan.uplink.y, 120, 32, t(data.mode === 'repeater' ? 'netmap.repeater' : 'netmap.router'), { class: 'nm-uplink-node' }));
      kids.push(node(plan.center.x, plan.center.y, 132, 36, 'TPPeak', { class: 'nm-center' }));
      // Schmal: Rate in zwei Zeilen rechts oben, damit nichts abgeschnitten wird
      const narrow = plan.width < 520;
      const speeds = [`↓ ${rate(traffic.down)}`, `↑ ${rate(traffic.up)}`];
      speeds.forEach((line, i) => kids.push(svg('text', {
        class: 'nm-rate', 'text-anchor': narrow ? 'end' : 'start',
        x: narrow ? plan.width - 6 : plan.center.x + 76,
        y: narrow ? plan.uplink.y - 2 + i * 16 : (plan.uplink.y + plan.center.y) / 2 - 4 + i * 16,
      }, line)));
      for (const g of plan.groups) {
        const total = groups.find((x) => x.key === g.key).devices.length;
        kids.push(node(g.x, g.y, NODE.groupWidth, NODE.groupHeight, `${t(`netmap.${g.key}`)} (${total})`, { class: 'nm-group' }));
        for (const p of g.devices) {
          const d = p.device;
          const open = () => showDetails(d);
          kids.push(svg('g', {
            class: `nm-node nm-device ${stateClass(d)}${selected === d.mac ? ' selected' : ''}${g.key === 'guest' ? ' guest' : ''}`,
            tabindex: 0, role: 'button', 'aria-label': `${label(d)}, ${d.ip || d.mac}`,
            onclick: open,
            onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } },
          },
          svg('rect', { x: p.x - p.width / 2, y: p.y - NODE.pillHeight / 2, width: p.width, height: NODE.pillHeight, rx: 10 }),
          svg('circle', { class: 'nm-dot', cx: p.x - p.width / 2 + 14, cy: p.y, r: 5 }),
          svg('text', { x: p.x - p.width / 2 + 26, y: p.y - 2, class: 'nm-name' }, clip(label(d), Math.floor((p.width - 34) / 7.5))),
          svg('text', { x: p.x - p.width / 2 + 26, y: p.y + 12, class: 'nm-sub' }, d.ip || d.mac)));
        }
        if (g.hidden) kids.push(svg('text', { class: 'nm-more', x: g.x, y: g.y + NODE.topGap + g.devices.length * (NODE.pillHeight + NODE.pillGap) - 8, 'text-anchor': 'middle' }, t('netmap.more', { n: g.hidden })));
      }
      const picture = svg('svg', {
        viewBox: `0 0 ${plan.width} ${plan.height}`, width: plan.width, height: plan.height, role: 'group',
        'aria-label': `${t('netmap.title')}: ${t('netmap.link_label', { down: rate(traffic.down), up: rate(traffic.up) })}`,
      }, kids);
      holder.replaceChildren(groups.length ? picture : h('p', { class: 'tile' }, t('netmap.empty')));

      listBody.replaceChildren(...data.devices
        .filter((d) => showOffline || d.online)
        .map((d) => h('tr', {}, h('td', {}, label(d)), h('td', {}, d.ip || d.mac),
          h('td', {}, t(`netmap.${d.guest ? 'guest' : (d.link || 'lan')}`)), h('td', {}, t(d.online ? 'netmap.legend_online' : 'netmap.legend_offline')))));
    };

    const poll = async () => {
      if (!document.hidden) {
        try {
          const [list, status] = await Promise.all([api.call('tppeak.devices', 'list'), api.call('tppeak.status', 'get')]);
          if (stopped) return;
          data = list;
          const now = Date.now();
          if (previous && status.net && previous.net && status.uptime >= previous.uptime) {
            const seconds = (now - previous.time) / 1000;
            traffic = { down: bitRate(previous.net.rx, status.net.rx, seconds), up: bitRate(previous.net.tx, status.net.tx, seconds) };
          }
          previous = { net: status.net, uptime: status.uptime, time: now };
          message.textContent = '';
          draw();
          if (selected) {
            const current = data.devices.find((d) => d.mac === selected);
            if (current) showDetails(current);
          }
        } catch (e) {
          if (stopped) return;
          if (e.code === 'auth') { api.logout(); dispatchEvent(new Event('hashchange')); return; }
          message.textContent = errorText(e);
        }
      }
      if (!stopped) timer = setTimeout(poll, INTERVAL);
    };

    root.append(message,
      h('div', { class: 'row' }, h('label', { class: 'choice' }, offlineBox, h('span', {}, t('netmap.show_offline')))),
      h('div', { class: 'nm-legend hint' }, ['online', 'offline', 'allow', 'block'].map((k) => h('span', { class: `nm-key ${k}` }, t(`netmap.legend_${k}`)))),
      holder, details,
      h('details', { class: 'netmap-list' }, h('summary', {}, t('netmap.as_list')),
        h('table', {}, listBody)),
      h('p', { class: 'hint' }, t('netmap.note')));

    // Breite der Karte an den verfügbaren Platz anpassen
    const measure = () => Math.max(320, Math.floor(holder.clientWidth || 640));
    width = measure();
    const resize = () => { const next = measure(); if (next !== width) { width = next; draw(); } };
    addEventListener('resize', resize);
    poll();

    return () => { stopped = true; clearTimeout(timer); removeEventListener('resize', resize); };
  },
};
