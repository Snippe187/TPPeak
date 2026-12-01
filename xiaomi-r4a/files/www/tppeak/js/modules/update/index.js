// Anforderung 19. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'update', req: 19, group: 'tppeak',
  packages: ["uclient-fetch","ca-bundle","libustream-mbedtls"],
  de: {
    "title": "Updates",
    "desc": "Gerät prüft selbst gegen das GitHub-Repo. Kein eigener Server, keine Push-Nachricht.",
    "features": [
      "Prüfung gegen xiaomi-r4a/update.json",
      "Nur passende Version (Geräte-ID)",
      "Kleines Symbol beim Öffnen der Oberfläche",
      "Installation nur nach Bestätigung, mit Prüfsumme und Signatur"
    ]
  },
  en: {
    "title": "Updates",
    "desc": "Device checks the GitHub repo itself. No own server, no push messages.",
    "features": [
      "Check against xiaomi-r4a/update.json",
      "Matching version only (device ID)",
      "Small icon when opening the UI",
      "Install only after confirmation, with checksum and signature"
    ]
  },
});
