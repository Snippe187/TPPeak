# Module nachrüsten

## Aus einem Gerüst ein Modul machen
1. In `js/modules/<id>/index.js` den Aufruf `plannedModule(...)` durch ein eigenes Objekt ersetzen
   (Vorbild: `system`):
   `{ id, req, group, status: 'basic' | 'ready', strings: { de, en }, render(root, { api, info }) }`.
   `render` darf `async` sein und eine Aufräumfunktion zurückgeben (Timer stoppen).
2. Backend: `files/usr/share/rpcd/ucode/tppeak-<id>.uc` mit Objekt `tppeak.<id>`.
3. Methoden in `acl.d/tppeak.json` eintragen. Nie etwas Neues unter `unauthenticated`.
4. Eingaben in `validate.uc` prüfen.
5. Mock in `dev/server.mjs` ergänzen, Pakete in `build/packages.txt`, Größe messen.
6. README-Tabelle aktualisieren, Tests laufen lassen.

Ein ganz neues Modul: Ordner anlegen und in `js/modules/registry.js` eintragen.

Regeln: DOM nur über `h()`, jeder Text in DE und EN, keine externen Ressourcen.

## Reihenfolge (Vorschlag) und Abhängigkeiten
| Schritt | Module | Hinweis |
|---|---|---|
| 1 | `radios`, `guest` | gebaut; offen: Gastnetz im AP-Modus (VLAN-Konzept). Zeitfenster-Baustein `timewindow.uc` für `parental` wiederverwenden |
| 2 | `backup`, dann `update` | manuelle Sicherung gebaut; offen: wöchentlich, SMB, Verschlüsselung |
| 3 | `security`, `netmap` | `devices` ausgebaut (WLAN-Clients, Verlauf im RAM): dieselbe Datenquelle nutzen |
| 4 | `schedules`, `parental` | Whitelist/Blacklist hier mit durchsetzen |
| 5 | `leases`, `adblock`, `wireguard`, `qos` | vor allem Router-Modus |
| 6 | `peers`, `mesh`, `speedtest` | `peers` und `mesh` brauchen ein zweites TPPeak-Gerät zum Testen |

## Entwurfsnotizen
- **update:** `xiaomi-r4a/update.json` im Repo (Geräte-ID, Revision, Version, Image-URL, SHA-256,
  Signatur). Das Gerät lädt sie per HTTPS und vergleicht; die Oberfläche zeigt nur ein Symbol im
  Platz `#header-notices`. Prüfsumme allein schützt nicht vor einem übernommenen Repo:
  Signaturschlüssel außerhalb des Repos halten.
- **peers:** TPPeak per mDNS ankündigen; Daten nur aus `tppeak.info`. Gefundene Einträge sind
  fremde Eingaben: Link nur aus der Adresse bauen, nie aus mitgeschickten URLs.
- **backup:** Archiv enthält WLAN-Schlüssel, Passwort-Hash und VPN-Schlüssel. Verschlüsseln,
  SMB-Zugangsdaten nur auf dem Gerät speichern.
