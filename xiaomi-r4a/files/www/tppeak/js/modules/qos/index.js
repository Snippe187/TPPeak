// Anforderung 9. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'qos', req: 9, group: 'network',
  packages: ["sqm-scripts","nft-qos / eigene nftables-Regeln"],
  de: {
    "title": "Priorisierung",
    "desc": "Bandbreite je Gerät oder Anwendung.",
    "features": [
      "Priorität je Gerät",
      "Anwendungsprofile",
      "Hinweis: Software-QoS und Hardware-Offloading schließen sich aus"
    ]
  },
  en: {
    "title": "QoS",
    "desc": "Bandwidth per device or application.",
    "features": [
      "Priority per device",
      "Application profiles",
      "Note: software QoS and hardware offloading exclude each other"
    ]
  },
});
