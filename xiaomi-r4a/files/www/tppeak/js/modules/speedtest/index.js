// Anforderung 15. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'speedtest', req: 15, group: 'tools',
  packages: ["Werkzeug noch offen"],
  de: {
    "title": "Speedtest",
    "desc": "Geschwindigkeit messen und Verlauf speichern. Die CPU des Geräts kann das Ergebnis begrenzen.",
    "features": [
      "Test starten",
      "Verlauf speichern (Flash schonen)",
      "Diagramm"
    ]
  },
  en: {
    "title": "Speed test",
    "desc": "Measure speed and keep history. The device CPU may limit results.",
    "features": [
      "Run test",
      "Store history (spare the flash)",
      "Chart"
    ]
  },
});
