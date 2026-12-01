// Anforderung 14. Siehe docs/MODULE.md, wie aus dem Gerüst ein fertiges Modul wird.
import { plannedModule } from '../../core/planned.js';

export default plannedModule({
  id: 'security', req: 14, group: 'protect',
  packages: [],
  de: {
    "title": "Sicherheit",
    "desc": "Hinweise zu auffälligen Ereignissen.",
    "features": [
      "Neues unbekanntes Gerät",
      "Viele fehlgeschlagene Anmeldungen",
      "Ereignisliste in der Oberfläche"
    ]
  },
  en: {
    "title": "Security",
    "desc": "Alerts for unusual events.",
    "features": [
      "New unknown device",
      "Many failed sign-ins",
      "Event list in the UI"
    ]
  },
});
