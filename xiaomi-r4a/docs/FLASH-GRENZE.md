# Flash-Grenze (16 MB)

Nicht der ganze Chip steht zur Verfügung: Bootloader, Funkkalibrierung und weitere Partitionen
gehen ab. Das OpenWrt-Profil begrenzt das Image auf rund 14,5 MB (`IMAGE_SIZE`: 14848k, v2 14784k;
Zweig 24.10, nur als Zusammenfassung gelesen, vor dem Build prüfen). Im Rest des Platzes liegt
auch das beschreibbare Overlay.

## Regeln
- Keine Frameworks, Webfonts oder Rastergrafiken; Grafiken als SVG. Systemschrift.
- Budget für die Oberfläche: 300 KiB unkomprimiert (per Test geprüft; Stand 2026-12-01 ca. 41 KiB).
- Module nach Möglichkeit ins Image einbauen (komprimiertes squashfs) statt nachinstallieren.
- Blocklisten, Verläufe und Logs nur im RAM; auf 128 MB RAM achten.
- Nach jeder neuen Paketgruppe mit dem ImageBuilder die Imagegröße messen und hier eintragen.

## Kandidaten (Größen noch NICHT gemessen)
| Modul | Paket | Bedenken |
|---|---|---|
| wireguard | `kmod-wireguard`, `wireguard-tools` | gering erwartet |
| qos | `sqm-scripts` | CPU-Last bei hohen Datenraten |
| adblock | `adblock-lean` oder `adblock` | RAM für Listen; Verfügbarkeit im Paketfeed prüfen |
| mesh | `usteer`, volle `wpad`-Variante | ersetzt `wpad-basic-*`, größer |
| backup (SMB) | CIFS-Kernelmodul oder `smbclient` | Samba-Werkzeuge können groß sein |
| speedtest | offen | keine Laufzeitumgebungen wie Python |
| update | `uclient-fetch`, `ca-bundle`, `libustream-*` | teils schon im Standardumfang |

## Messwerte
Noch keine.
