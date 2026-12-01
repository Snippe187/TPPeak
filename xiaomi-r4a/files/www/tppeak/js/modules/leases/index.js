// Anforderung 7. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'leases', req: 7, group: 'network',
  packages: [],
  de: {
    "title": "Feste IP-Adressen",
    "desc": "Adressen fest zuweisen. Die Liste startet leer; nur im Router-Modus sinnvoll.",
    "features": [
      "Zuweisung anlegen, ändern, löschen",
      "Übernahme aus der Geräteliste"
    ]
  },
  en: {
    "title": "Static IP addresses",
    "desc": "Assign fixed addresses. The list starts empty; only useful in router mode.",
    "features": [
      "Add, edit, delete assignments",
      "Pick from device list"
    ]
  },
});
