// Kleines Verlaufsdiagramm (eine Datenreihe, eine Achse) als Inline-SVG, ohne Bibliothek.
// Beschriftungen sind HTML, damit sie beim Strecken des SVG nicht verzerren.
import { h } from './dom.js';

const WIDTH = 600;
const HEIGHT = 140;

function svg(tag, attributes = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  el.append(...children);
  return el;
}

/**
 * length: Anzahl der Plätze auf der x-Achse; format: Wert -> Text; ago: Sekunden -> Text.
 * update(samples, max): samples = [{ time (ms), value (Zahl oder null) }], neueste zuletzt.
 */
export function lineChart({ title, length, format, ago }) {
  const area = svg('path', { class: 'chart-area' });
  const line = svg('path', { class: 'chart-line', 'vector-effect': 'non-scaling-stroke' });
  const cross = svg('line', { class: 'chart-cross', y1: 0, y2: HEIGHT, 'vector-effect': 'non-scaling-stroke' });
  const grid = [0.5, HEIGHT / 2, HEIGHT - 0.5].map((y) =>
    svg('line', { class: 'chart-grid', x1: 0, x2: WIDTH, y1: y, y2: y, 'vector-effect': 'non-scaling-stroke' }));
  const picture = svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', role: 'img' },
    ...grid, area, line, cross);
  const dot = h('span', { class: 'chart-dot', hidden: true });
  const tip = h('span', { class: 'chart-tip', hidden: true });
  const top = h('span');
  const middle = h('span');
  const value = h('strong', { class: 'chart-value' }, '–');
  const rows = h('tbody');
  const plot = h('div', { class: 'chart-plot', tabIndex: 0 }, picture, dot, tip);

  let data = [];
  let max = 1;
  let hover = null;

  const x = (i) => ((length - data.length + i) / (length - 1)) * WIDTH;
  const y = (v) => HEIGHT - (Math.min(v, max) / max) * (HEIGHT - 2) - 1;

  const showHover = () => {
    const sample = hover === null ? null : data[hover];
    const visible = !!sample && sample.value !== null;
    dot.hidden = tip.hidden = !visible;
    cross.style.display = visible ? '' : 'none';
    if (!visible) return;
    const left = (x(hover) / WIDTH) * 100;
    cross.setAttribute('x1', x(hover));
    cross.setAttribute('x2', x(hover));
    dot.style.left = `${left}%`;
    dot.style.top = `${(y(sample.value) / HEIGHT) * 100}%`;
    tip.textContent = `${format(sample.value)} · ${ago(Math.round((data.at(-1).time - sample.time) / 1000))}`;
    tip.style.left = `${left}%`;
    tip.style.transform = `translateX(-${left}%)`;
  };

  const nearest = (clientX) => {
    const box = plot.getBoundingClientRect();
    const slot = Math.round(((clientX - box.left) / box.width) * (length - 1));
    const index = slot - (length - data.length);
    return data.length ? Math.max(0, Math.min(data.length - 1, index)) : null;
  };
  plot.addEventListener('pointermove', (e) => { hover = nearest(e.clientX); showHover(); });
  plot.addEventListener('pointerleave', () => { hover = null; showHover(); });
  plot.addEventListener('blur', () => { hover = null; showHover(); });
  plot.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || !data.length) return;
    e.preventDefault();
    hover = Math.max(0, Math.min(data.length - 1, (hover ?? data.length - 1) + (e.key === 'ArrowLeft' ? -1 : 1)));
    showHover();
  });

  const tableSummary = h('summary');
  const element = h('section', { class: 'tile chart' },
    h('div', { class: 'chart-head' }, h('h2', {}, title), value),
    h('div', { class: 'chart-body' }, h('div', { class: 'chart-y' }, top, middle, h('span', {}, '0')), plot),
    h('div', { class: 'chart-x' }, h('span', {}, ago((length - 1) * 2)), h('span', {}, ago(0))),
    h('details', {}, tableSummary, h('table', {}, rows)));

  return {
    element,
    tableSummary,
    update(samples, nextMax) {
      data = samples.slice(-length);
      max = nextMax;
      let path = '';
      let fill = '';
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const points = run.map(([px, py]) => `${px},${py}`).join('L');
        path += `M${points}`;
        fill += `M${run[0][0]},${HEIGHT}L${points}L${run.at(-1)[0]},${HEIGHT}Z`;
        run = [];
      };
      data.forEach((s, i) => (s.value === null ? flush() : run.push([x(i), y(s.value)])));
      flush();
      line.setAttribute('d', path);
      area.setAttribute('d', fill);
      const latest = data.at(-1)?.value;
      value.textContent = latest === null || latest === undefined ? '–' : format(latest);
      picture.setAttribute('aria-label', `${title}: ${value.textContent}`);
      top.textContent = format(max);
      middle.textContent = format(max / 2);
      rows.replaceChildren(...data.slice(-10).reverse().map((s) => h('tr', {},
        h('td', {}, ago(Math.round((data.at(-1).time - s.time) / 1000))),
        h('td', {}, s.value === null ? '–' : format(s.value)))));
      showHover();
    },
  };
}
