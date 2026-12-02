# Vorlage für Geräte-READMEs

Jede `<gerät>/README.md` hat diese Abschnitte (`## …`) in dieser Reihenfolge. Ein Test (`tests/docs.test.mjs`) prüft das.

1. **Gerät** – Modell, SoC, RAM, Flash, Funk, Ports, Ziel-Firmware; Hinweise zur Hardware-Revision
2. **Status (JJJJ-MM-TT)** – was gebaut ist, was im Container und was auf echter Hardware getestet ist; immer mit Datum
3. **Funktionen** – Tabelle mit Stand je Funktion (Container / Gerät)
4. **Entwickeln ohne Gerät**
5. **Bauen**
6. **Installieren** – inklusive Wiederherstellungsweg
7. **Weitere Dokumente**

Weitere Geräteordner-Regeln:
- Eine Datei `VERSION` (SemVer, nur die Zahl), sobald es Firmware-Quellen gibt. Platzhalter-Ordner haben keine.
- Im Wurzel-`README.md` steht das Gerät in der Tabelle „Geräte“ (Hardware, Stand, Version, letzte Prüfung).
- Änderungen stehen im [CHANGELOG](../CHANGELOG.md) unter dem Gerät.
- Keine ungeprüften Angaben als Tatsachen: lieber „folgt“ oder „nicht getestet“ als geraten.
- Keine Passwörter, Schlüssel, Sicherungen oder echten MAC-/IP-Daten; nur Beispiele aus den reservierten Bereichen.
