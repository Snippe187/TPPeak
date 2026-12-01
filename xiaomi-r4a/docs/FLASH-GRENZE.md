# Flash-Grenze (16 MB)

Nicht der ganze Chip steht zur Verfügung: Bootloader, Funkkalibrierung und weitere Partitionen
gehen ab. Das OpenWrt-Profil begrenzt das Image auf rund 14,5 MB (`IMAGE_SIZE`: 14848k, v2 14784k;
OpenWrt 25.12.6 `profiles.json`: v1 15204352, v2 15138816 Bytes). Im Rest des Platzes liegt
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
| wireguard | `wireguard-tools` (zieht `kmod-wireguard` nach) | im Image vorgesehen, Größe noch nicht gemessen |
| qos | `sqm-scripts` (zieht `tc`, `kmod-sched-cake`, `kmod-ifb` nach) | im Image vorgesehen, Größe noch nicht gemessen; CPU-Last bei hohen Datenraten nicht gemessen |
| adblock | kein Paket: eigene Umsetzung mit dnsmasq (`addnhosts`) | keine zusätzliche Imagegröße; RAM für die Liste: etwa 10 bis 15 MB bei 80 000 Domains (geschätzt, nicht gemessen) |
| mesh | `usteer` (26 KiB), `wpad-mbedtls` (854 KiB statt 508 KiB für `wpad-basic-mbedtls`) | im Image, gebaut und gemessen (siehe Messwerte). `wpad-mesh-mbedtls` (756 KiB) nur für ein Funk-Mesh nötig |
| backup (SMB, Verschlüsselung) | `kmod-fs-cifs` (281 KB), `cifsmount` (13 KB) samt kleinen Abhängigkeiten, `openssl-util` (mit `libopenssl3`, 1,75 MB) | im Image vorgesehen; Größen aus dem Paketarchiv, Image noch nicht gebaut und gemessen (erwartet: etwa 2,5 MB mehr) |
| speedtest | kein Paket (`uclient-fetch`, `ping`, ucode) | keine zusätzliche Imagegröße |
| peers | `umdns` (19 KB) | im Image vorgesehen, Gesamtgröße noch nicht gemessen |
| update | `uclient-fetch`, `ca-bundle`, `libustream-*` | im Standardumfang des Images (auch der Werbeblocker nutzt sie); keine zusätzliche Größe erwartet |

## Messwerte
| Datum | Stand | Sysupgrade-Image (v1) | Grenze |
|---|---|---|---|
| 2026-12-01 | Grundgerüst, OpenWrt 25.12.6, ohne Pakete späterer Module | 7 275 086 Bytes (ca. 48 %) | 15 204 352 Bytes |
| 2026-12-01 | alle bisherigen Module, mit wpad-mbedtls (11v) und usteer | 7 602 766 Bytes (ca. 50 %) | 15 204 352 Bytes |
| 2026-12-01 | alle Module bis WireGuard, mit sqm-scripts, dnsmasq-full, wireguard-tools | 8 716 878 Bytes (ca. 57 %) | 15 204 352 Bytes |

## Kindersicherung
`dnsmasq-full` (199 KiB statt 143 KiB für `dnsmasq`, +56 KiB) wegen `nftset`, zieht `nftables-json` (292 KiB) nach.
Noch nicht gebaut und gemessen.
