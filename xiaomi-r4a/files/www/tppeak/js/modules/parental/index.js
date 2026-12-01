// Anforderung 11. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'parental', req: 11, group: 'protect',
  packages: [],
  de: {
    "title": "Kindersicherung",
    "desc": "Webseiten und Kategorien je Gerät sperren. DNS-Filter lassen sich z. B. mit eigenem DoH oder VPN umgehen.",
    "features": [
      "Regeln je Gerät",
      "Kategorien",
      "Zeitfenster (über Modul Zeitpläne)"
    ]
  },
  en: {
    "title": "Parental controls",
    "desc": "Block sites and categories per device. DNS filters can be bypassed, e.g. by own DoH or VPN.",
    "features": [
      "Per-device rules",
      "Categories",
      "Time windows (via Schedules module)"
    ]
  },
});
