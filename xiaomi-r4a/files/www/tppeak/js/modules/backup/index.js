// Anforderung 16. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'backup', req: 16, group: 'tools',
  packages: ["SMB-Client (Größe prüfen)"],
  de: {
    "title": "Sicherung",
    "desc": "Manuell und wöchentlich automatisch. Sicherungen enthalten Geheimnisse.",
    "features": [
      "Manuell herunterladen und einspielen",
      "Wöchentlich automatisch",
      "Ziel wählbar, z. B. SMB-Freigabe",
      "Verschlüsselung der Sicherung"
    ]
  },
  en: {
    "title": "Backup",
    "desc": "Manual and automatic weekly. Backups contain secrets.",
    "features": [
      "Manual download and restore",
      "Weekly automatic run",
      "Selectable target, e.g. SMB share",
      "Backup encryption"
    ]
  },
});
