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
