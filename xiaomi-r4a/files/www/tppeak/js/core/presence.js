// Rechnet Anwesenheitszeiträume in Balkenabschnitte (Prozent) eines Zeitfensters um.
const DAY = 86400;
// Eine einzelne Erfassung soll sichtbar bleiben.
const MIN_SECONDS = 300;

/** periods: [[start, ende], …] in Sekunden. Ergebnis: [{ left, width, start, end }]. */
export function timeline(periods, now, window = DAY) {
  const from = now - window;
  return (periods ?? [])
    .filter(([start, end]) => end >= from && start <= now)
    .map(([start, end]) => {
      const shownStart = Math.max(start, from);
      const length = Math.min(Math.max(end - shownStart, MIN_SECONDS), window);
      const left = Math.min(((shownStart - from) / window) * 100, 100 - (length / window) * 100);
      return { left, width: (length / window) * 100, start, end };
    });
}
