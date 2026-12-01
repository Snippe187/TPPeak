# Testen und Bauen auf einem NAS mit Docker

Geschrieben für ein Synology mit x86_64-Prozessor und Container Manager (DSM 7.2).
> **Funktioniert auf dem getesteten NAS nicht** (2026-12-01, Synology DS216+II, Kernel 3.10.108):
> HTTPS scheiterte im Container mit „Critical entropy source failure“. Über HTTP ließen sich die
> Pakete sehr langsam installieren, danach war `ubus` nicht erreichbar (Ursache nicht geklärt).
> Der Image-Bau wurde dort nie versucht. Maßgeblich ist jetzt GitHub Actions
> (`.github/workflows/xiaomi-r4a.yml`), das dieselben Skripte nutzt.

## Downloads
| Schritt | Quelle | Größe |
|---|---|---|
| 1 Test | `ghcr.io/openwrt/rootfs:x86_64-25.12.6` | ca. 5 MB komprimiert |
| 1 Test | Pakete von downloads.openwrt.org | nicht gemessen, wenige MB erwartet |
| 2 Bau | `ghcr.io/openwrt/imagebuilder:ramips-mt7621-v25.12.6` | ca. 1,5 GB komprimiert |
| 2 Bau | ggf. weitere Pakete von downloads.openwrt.org | nicht gemessen |

Entpackt braucht der ImageBuilder deutlich mehr Platz. Plane vorsichtshalber 10 GB freien
Speicher ein (Schätzung).

## Vorbereiten
1. Prozessor prüfen: DSM → Systemsteuerung → Info-Center. Er muss Intel oder AMD sein.
2. In der File Station im Freigabeordner `docker` den Ordner `tppeak` anlegen.
3. Den **Inhalt** von `xiaomi-r4a/` dorthin kopieren (ohne `node_modules`).
4. Darin den Ordner `nas/out` anlegen, falls er fehlt.

So muss es aussehen:
```
docker/tppeak/
  VERSION
  build/
  files/
  nas/
    out/
    test/compose.yaml
    build/compose.yaml
```

Die Container sehen nur diesen Ordner: `tppeak` lesend, `nas/out` schreibend. Keine Ports,
kein `privileged`, kein Docker-Socket. Der Ordner `docker` sollte nicht für andere beschreibbar sein.

## Schritt 1: Backend-Test
1. Container Manager → **Projekt** → **Erstellen**.
2. Name `tppeak-test`, Pfad `docker/tppeak/nas/test`, die vorhandene `compose.yaml` verwenden.
3. Ein Web-Portal wird nicht gebraucht. Erstellen und starten.
4. Der Container beendet sich von selbst. Das ist normal, auch wenn das Projekt als gestoppt erscheint.
5. Ergebnis: `docker/tppeak/nas/out/test.log`. Die letzte Zeile beginnt mit `ERGEBNIS:`.

Bleibt das Protokoll länger als ein paar Minuten ohne `ERGEBNIS:`, hängt vermutlich ein Aufruf:
Projekt stoppen und das Protokoll trotzdem weitergeben.

## Schritt 2: Image bauen (erst nach bestandenem Schritt 1)
Wie oben, Name `tppeak-build`, Pfad `docker/tppeak/nas/build`.
Ergebnis: `nas/out/build.log` und `nas/out/image/`.

**Das Image nicht flashen.** Hardware-Revision, Sicherung der Original-Partitionen und
Wiederherstellungsweg sind noch offen.

## Was der Test nicht abdeckt
Echtes WLAN, Netzwerkports, die Erreichbarkeit nach dem Umschalten, Neustart, `uci-defaults`
und die ARP-basierte Geräteerkennung. Der Container ist x86_64, der Router MIPS.

## Aufräumen
Projekte im Container Manager löschen, die Images unter **Image** entfernen, bei Bedarf den
Ordner `docker/tppeak` löschen.

## Ältere DSM-Versionen
Mit dem alten Paket „Docker“ gibt es keine Projekt-Ansicht. Dann die DSM-Version nennen,
bevor du etwas startest.
