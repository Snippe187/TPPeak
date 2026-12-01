// Anforderung 13. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'schedules', req: 13, group: 'tools',
  packages: [],
  de: {
    "title": "Zeitpläne",
    "desc": "Gemeinsame Zeitsteuerung für andere Module.",
    "features": [
      "Zeitfenster je Wochentag",
      "Nutzer: WLAN-Bänder, Kindersicherung",
      "Ausführung über cron, nur bei gültiger Uhrzeit"
    ]
  },
  en: {
    "title": "Schedules",
    "desc": "Shared timing engine for other modules.",
    "features": [
      "Time windows per weekday",
      "Consumers: Wi-Fi bands, parental controls",
      "Run via cron, only with valid time"
    ]
  },
});
