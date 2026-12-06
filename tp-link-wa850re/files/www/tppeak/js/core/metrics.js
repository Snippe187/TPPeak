// Reine Rechenfunktionen für die Startseite (ohne DOM, testbar).

/** CPU-Auslastung in Prozent zwischen zwei Zählerständen oder null. */
export function cpuPercent(previous, current) {
  const total = current.total - previous.total;
  const busy = current.busy - previous.busy;
  if (!(total > 0) || busy < 0) return null;
  return Math.min(100, (busy / total) * 100);
}

export function memoryPercent({ total, available }) {
  return total > 0 ? Math.min(100, Math.max(0, ((total - available) / total) * 100)) : null;
}

/** Bit pro Sekunde aus zwei Byte-Zählern. null nach Neustart oder Zählerrücksprung. */
export function bitRate(previous, current, seconds) {
  const bytes = current - previous;
  return seconds > 0 && bytes >= 0 ? (bytes * 8) / seconds : null;
}

/** Runde Obergrenze für die y-Achse: 1, 2 oder 5 mal Zehnerpotenz. */
export function niceMax(value, minimum = 1) {
  const v = Math.max(value, minimum);
  const power = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((f) => f * power).find((step) => step >= v);
}

export function formatRate(bits, locale = 'de') {
  const units = ['bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s'];
  let value = bits;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) { value /= 1000; unit++; }
  return `${value.toLocaleString(locale, { maximumFractionDigits: value < 10 && unit ? 1 : 0 })} ${units[unit]}`;
}

export function formatDuration(seconds) {
  const s = Math.floor(seconds);
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return `${days ? `${days} d ` : ''}${hours} h ${minutes} min`;
}
