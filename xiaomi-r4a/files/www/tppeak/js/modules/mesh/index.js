// Anforderung 17. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'mesh', req: 17, group: 'network',
  packages: ["usteer","wpad (Variante prüfen)"],
  de: {
    "title": "Mesh und Roaming",
    "desc": "Nahtloses WLAN zwischen TPPeak-Geräten.",
    "features": [
      "Geräte koppeln",
      "Roaming mit 802.11k/v/r",
      "Kabel- oder Funk-Backhaul"
    ]
  },
  en: {
    "title": "Mesh and roaming",
    "desc": "Seamless Wi-Fi across TPPeak devices.",
    "features": [
      "Pair devices",
      "Roaming with 802.11k/v/r",
      "Wired or wireless backhaul"
    ]
  },
});
