// Anforderung 10. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'adblock', req: 10, group: 'protect',
  packages: ["adblock-lean (oder adblock)"],
  de: {
    "title": "Werbeblocker",
    "desc": "DNS-Filter für das ganze Netz. Wirkt nur, wenn das Gerät DNS-Server der Clients ist.",
    "features": [
      "Ein/aus",
      "Blocklisten wählen (nur im RAM halten)",
      "Ausnahmen",
      "Statistik"
    ]
  },
  en: {
    "title": "Ad blocker",
    "desc": "Network-wide DNS filter. Only works if the device is the clients’ DNS server.",
    "features": [
      "On/off",
      "Choose blocklists (kept in RAM only)",
      "Exceptions",
      "Statistics"
    ]
  },
});
