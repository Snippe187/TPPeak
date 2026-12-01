// Zeitfenster-Schreibweise wie in usr/share/ucode/tppeak/timewindow.uc: "12345 23:00-06:00".
const PATTERN = /^([1-7]{1,7}) ((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/;

export function decodeWindow(text) {
  const m = PATTERN.exec(text ?? '');
  return m ? { days: [...m[1]].map(Number), from: m[2], to: m[3] } : null;
}

/** Gibt die Schreibweise zurück oder null bei ungültiger Eingabe. */
export function encodeWindow({ days, from, to }) {
  const text = `${[...new Set(days)].sort((a, b) => a - b).join('')} ${from}-${to}`;
  return from !== to && PATTERN.test(text) ? text : null;
}

/** Tage als Kurztext: aufeinanderfolgende Tage werden zu "Mo–Fr", sonst "Mo, Mi". names: sieben Kurznamen ab Montag. */
export function formatDays(days, names) {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return null; // täglich: Aufrufer wählt den Text
  const parts = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j - i >= 2 ? `${names[sorted[i] - 1]}–${names[sorted[j] - 1]}` : sorted.slice(i, j + 1).map((d) => names[d - 1]).join(', '));
    i = j + 1;
  }
  return parts.join(', ');
}
