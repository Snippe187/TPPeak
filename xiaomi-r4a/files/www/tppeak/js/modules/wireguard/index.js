// Anforderung 8. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'wireguard', req: 8, group: 'protect',
  packages: ["kmod-wireguard","wireguard-tools","qrencode (optional)"],
  de: {
    "title": "Fernzugriff (WireGuard)",
    "desc": "VPN ins Heimnetz. Schlüssel entstehen nur auf dem Gerät.",
    "features": [
      "Server einrichten",
      "Clients anlegen und entfernen",
      "Konfiguration oder QR-Code ausgeben",
      "Portfreigabe bzw. DynDNS-Hinweise"
    ]
  },
  en: {
    "title": "Remote access (WireGuard)",
    "desc": "VPN into the home network. Keys are created on the device only.",
    "features": [
      "Set up server",
      "Add and remove clients",
      "Export config or QR code",
      "Port forwarding / DynDNS hints"
    ]
  },
});
