// Anforderung 18. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'peers', req: 18, group: 'tppeak',
  packages: ["umdns"],
  de: {
    "title": "TPPeak-Geräte im Netzwerk",
    "desc": "Andere TPPeak-Geräte automatisch finden.",
    "features": [
      "Erkennung per mDNS",
      "Liste mit Gerät und Version",
      "Knopf zur Weboberfläche"
    ]
  },
  en: {
    "title": "TPPeak devices on the network",
    "desc": "Find other TPPeak devices automatically.",
    "features": [
      "Discovery via mDNS",
      "List with model and version",
      "Button to open web UI"
    ]
  },
});
