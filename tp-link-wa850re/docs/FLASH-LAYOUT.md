# Flash-Layout TL-WA850RE v1 (Aufkleber 1.24 / 1.25)

Stand 2026-12-06. Quelle: OpenWrt-Quellbaum **v19.07.10**, Dateien `target/linux/ath79/dts/ar9341_tplink_tl-wa.dtsi`,
`ar9341_tplink_tl-wa850re-v1.dts`, `target/linux/ath79/image/tiny-tp-link.mk` und `common-tp-link.mk`.
**Aus dem Quellcode gelesen, am Gerät noch NICHT bestätigt** (kein Auslesen per Konsole, kein `/proc/mtd`).

## Hardware
- SoC Atheros/Qualcomm **AR9341**, SPI-NOR-Flash **4 MB**, 32 MB RAM (RAM-Angabe nicht aus dem Baum, aus dem Wiki).
- Ein Ethernet-Port, 2,4-GHz-WLAN (Chip im SoC, `wmac`).
- Seriell: `ttyATH0`, 115200 Baud (`uart` im dtsi aktiv).
- Tasten: Reset = GPIO 17, WPS = GPIO 16 (beide aktiv niedrig). LEDs: LAN 20, WLAN 13, RE 15, Signal 1 bis 5 = GPIO 0 bis 4.

## Partitionen (4 MB = 0x400000)
| Name | Start | Größe | Hinweis |
|---|---|---|---|
| `u-boot` | 0x000000 | 0x020000 (128 KiB) | schreibgeschützt; enthält an 0x1fc00 die MAC-Adresse |
| `firmware` | 0x020000 | 0x3d0000 (3904 KiB) | Kernel + SquashFS + Overlay (JFFS2), Typ `tplink,firmware` |
| `art` | 0x3f0000 | 0x010000 (64 KiB) | schreibgeschützt; WLAN-Kalibrierdaten ab Offset 0x1000 |

Summe: 0x20000 + 0x3d0000 + 0x10000 = 0x400000. **Es gibt keine eigene Konfigurationspartition**, das Overlay liegt im Rest von `firmware`.

## Image
- Profil `tplink_tl-wa850re-v1`, `TPLINK_FLASHLAYOUT := 4Mlzma`, `IMAGE_SIZE := 3904k` (= 3 997 696 Bytes), `TPLINK_HWID := 0x08500001`.
- Kennung passt zu der Datei `wa850re.bin` in Downloads (Kopf: 0x08500001, OpenWrt r29233).
- Blockgröße 64 KiB. Alles, was Kernel + SquashFS über 3904 KiB bringt, passt nicht; der Rest der 3904 KiB ist das beschreibbare Overlay.

## Wichtige Folgen
1. **Kein `ucode`, kein `rpcd-mod-ucode` in 19.07.** Das Xiaomi-Backend (ucode) lässt sich nicht übernehmen. Das Backend hier besteht aus
   **Shell-Skripten als rpcd-Exec-Plugins** (`/usr/libexec/rpcd/<objekt>`, Ein-/Ausgabe JSON über `jshn`). Lua wäre zu groß.
2. Die Image-Grenze (3 997 696 Bytes) ist **sehr** eng. Jedes Paket muss gemessen werden, siehe `build/packages.txt`.
3. Ob 1.24 und 1.25 dasselbe Flash-Layout haben, ist **unbestätigt**. Beide laufen laut OpenWrt-Geräteseite unter dem Image `tl-wa850re-v1`;
   vor dem ersten Flashen an beiden Geräten `cat /proc/mtd` bzw. U-Boot-`flinfo` über die serielle Konsole prüfen.
4. Wiederherstellung ohne Löten ist **nicht gesichert** (siehe Notiz im Vault): serielle Konsole 3,3 V, 115200 8N1.

## Zu prüfen am Gerät (vor dem Flashen)
- [ ] Flash-Chip-Typ und -Größe (U-Boot-Ausgabe)
- [ ] `/proc/mtd` unter der Original-Firmware bzw. OpenWrt
- [ ] MAC-Adresse an `u-boot` + 0x1fc00 stimmt mit dem Aufkleber überein
- [ ] Sicherung der gesamten 4 MB (insbesondere `art`!) **vor** dem ersten Flashen
