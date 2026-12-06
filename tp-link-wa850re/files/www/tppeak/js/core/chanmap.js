// Geometrie für die Kanalgrafik (reine Berechnung, getrennt vom Zeichnen, damit sie testbar ist).
// Jedes fremde Netz wird als Hügel über seinem Kanal gezeichnet: Höhe = Signalstärke, Breite = belegte Kanäle (2,4 GHz: ±2 Kanäle).
export const WIDTH = 600;
export const PLOT = 150;
// Farben der fremden Netze, der Reihe nach vergeben (kein Gelb: das ist der empfohlene Kanal). Die Farbe unterscheidet nur die Netze
// voneinander, sie bedeutet nichts anderes.
export const COLORS = ['#FF8A5C', '#4FC3F7', '#7BD88F', '#B388FF', '#FF7EB6', '#6C8CFF', '#3DDCC8', '#E0A458']; // Höhe der Zeichenfläche; darunter Platz für die Beschriftung

/** Signal (dBm) auf 0 bis 1: -100 dBm und schwächer ergibt 0, -20 dBm und stärker ergibt 1. */
export function strength(signal) {
  if (typeof signal !== 'number' || Number.isNaN(signal)) return 0;
  return (Math.min(-20, Math.max(-100, signal)) + 100) / 80;
}

/**
 * band: '2g' | '5g'; allowed: wählbare Kanäle (Text); aps: [{ channel, signal }]; recommended/current: Kanal (Text) oder null.
 * Ergebnis: { axis: [{ channel, x, allowed }], humps: [{ channel, signal, x, half, height }], recommended: { x, half } | null,
 *             current: { x } | null }
 */
export function layout({ band, allowed, aps = [], recommended = null, current = null }) {
  const pad = 14;
  const inner = WIDTH - pad * 2;
  const allowedNumbers = allowed.map(Number);
  let axis; let xOf; let half; let cell;

  if (band === '2g') {
    const seen = aps.map((a) => a.channel).filter((c) => c >= 1 && c <= 14);
    const lo = 1;
    const hi = Math.min(14, Math.max(11, ...seen));
    // Rand von zwei Kanälen, damit die Hügel an den Enden nicht abgeschnitten werden
    const step = inner / (hi - lo + 4);
    axis = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    xOf = (c) => pad + (c - lo + 2) * step;
    half = step * 2;
    cell = step;
  } else {
    axis = [...new Set([...allowedNumbers, ...aps.map((a) => a.channel)])].sort((a, b) => a - b);
    const slot = inner / axis.length;
    xOf = (c) => pad + (axis.indexOf(c) + 0.5) * slot;
    half = slot * 0.42;
    cell = slot;
  }

  const humps = aps.filter((a) => axis.includes(a.channel)).map((a, i) => ({
    color: COLORS[i % COLORS.length], channel: a.channel, signal: a.signal, x: xOf(a.channel), half, height: Math.round(strength(a.signal) * (PLOT - 10) * 10) / 10,
  }));
  const rec = recommended != null && axis.includes(Number(recommended)) ? { x: xOf(Number(recommended)), half: cell / 2 } : null;
  const cur = current != null && current !== 'auto' && axis.includes(Number(current)) ? { x: xOf(Number(current)) } : null;
  return { axis: axis.map((c) => ({ channel: c, x: xOf(c), allowed: allowedNumbers.includes(c) })), humps, recommended: rec, current: cur };
}
