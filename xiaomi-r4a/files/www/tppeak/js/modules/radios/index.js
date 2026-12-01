// Anforderung 4. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'radios', req: 4, group: 'network',
  packages: [],
  de: {
    "title": "WLAN-Bänder",
    "desc": "2,4 und 5 GHz einzeln steuern.",
    "features": [
      "2,4 GHz ein/aus",
      "5 GHz ein/aus",
      "Zeitplan je Band (über Modul Zeitpläne)"
    ]
  },
  en: {
    "title": "Wi-Fi bands",
    "desc": "Control 2.4 and 5 GHz separately.",
    "features": [
      "2.4 GHz on/off",
      "5 GHz on/off",
      "Per-band schedule (via Schedules module)"
    ]
  },
});
