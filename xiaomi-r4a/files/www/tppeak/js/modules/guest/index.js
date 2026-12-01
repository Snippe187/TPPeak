// Anforderung 5. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'guest', req: 5, group: 'network',
  packages: [],
  de: {
    "title": "Gastnetz",
    "desc": "Getrenntes WLAN für Besuch.",
    "features": [
      "Ein/aus",
      "Eigener Name und Passwort",
      "Isoliert vom Heimnetz (im AP-Modus braucht das ein eigenes Konzept, z. B. VLAN)"
    ]
  },
  en: {
    "title": "Guest network",
    "desc": "Separate Wi-Fi for visitors.",
    "features": [
      "On/off",
      "Own name and password",
      "Isolated from home network (AP mode needs its own concept, e.g. VLAN)"
    ]
  },
});
