# Mitarbeiten an TPPeak

Danke fürs Interesse! Kurz die Regeln, damit das Repo ordentlich bleibt.

## Grundsätze
- **Ein Ordner pro Gerät**, kein gemeinsamer Codekern. Wird ein Feature auch für ein anderes Gerät gebraucht, wird es dort nachgezogen.
- **Nichts Ungeprüftes als Tatsache schreiben.** Was nur im Container oder gar nicht getestet ist, steht auch so in der Doku
  („Container“ / „Gerät“ in der Funktionstabelle).
- **Keine Geheimnisse**: keine Passwörter, Schlüssel, Sicherungen, Tokens oder echten MAC-/IP-Daten, auch nicht in Tests oder Beispielen.
  Für Beispiele den Dokumentationsbereich `00:00:5E:00:53:xx` (RFC 7042) und OpenWrt-Standardadressen nutzen.
- Die Oberfläche setzt Texte nur über Textknoten (`h()`), nie über `innerHTML`; fremde Eingaben (Gerätenamen, Netze) gelten als unsicher.

## Lokal arbeiten (Xiaomi-Ordner)
```sh
cd xiaomi-r4a
node dev/server.mjs --configured   # Oberfläche mit simuliertem Backend
node --test tests/ui.test.mjs      # Oberflächen-Tests
```
Das Backend wird in einem OpenWrt-Container getestet (`nas/test/backend-test.sh`, läuft in GitHub Actions). Die Doku wird mit
`node --test tests/docs.test.mjs` (im Wurzelordner) geprüft.

## Änderungen einreichen
1. Branch anlegen, kleine, nachvollziehbare Commits mit aussagekräftiger Nachricht.
2. Tests ergänzen oder anpassen; alle drei Prüfungen (Oberfläche, Backend, Doku) müssen grün sein.
3. Doku mitziehen: Geräte-README (Status, Funktionstabelle), betroffene Dokumente in `docs/`, [CHANGELOG](CHANGELOG.md).
4. Pull Request mit der Vorlage öffnen.

## Ein neues Gerät hinzufügen
Neuen Top-Level-Ordner anlegen, `README.md` nach der [Vorlage](docs/GERAETE-README-VORLAGE.md) schreiben, Zeile in die Geräte-Tabelle im
Wurzel-`README.md` und einen Abschnitt im CHANGELOG ergänzen. Vor dem Flashen Hardware-Revision und Wiederherstellungsweg klären.

## Lizenz
Beiträge stehen wie das Repo unter der [MIT-Lizenz](LICENSE).
