// Anforderung 12. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'netmap', req: 12, group: 'network',
  packages: [],
  de: {
    "title": "Netzwerkkarte",
    "desc": "Live-Grafik des Netzes.",
    "features": [
      "SVG-Karte ohne Grafikbibliothek",
      "Verbindungsart je Gerät (LAN, 2,4 GHz, 5 GHz)",
      "Live-Aktualisierung"
    ]
  },
  en: {
    "title": "Network map",
    "desc": "Live graph of the network.",
    "features": [
      "SVG map without charting library",
      "Connection type per device (LAN, 2.4 GHz, 5 GHz)",
      "Live refresh"
    ]
  },
});
