# Sicherheit

## Umgesetzt
- Admin-Passwort = Passwort von `root` (rpcd-Anmeldung, gilt damit auch für SSH). Es ist vom
  WLAN-Passwort getrennt; gleiche Werte werden abgelehnt.
- Ohne Anmeldung nur `tppeak.info` (Produkt, Gerät, Version, eingerichtet, Betriebsart).
- Eingabeprüfung im Backend; Passwort geht nur über stdin an `passwd`.
- Oberfläche erzeugt DOM nur mit Textknoten, weil Gerätenamen fremdbestimmt sind (per Test geprüft).

## Bekannte Lücken
- **Nur HTTP.** Passwörter gehen unverschlüsselt durch das LAN. HTTPS mit eigenem Zertifikat nachrüsten.
- **Vor der Einrichtung** kann jeder im LAN das Gerät übernehmen (kein Root-Passwort, wie bei OpenWrt).
- Keine eigene Bremse gegen Passwort-Raten (Modul `security`).
- Sitzungsschlüssel liegt in `sessionStorage`; keine Content-Security-Policy.
- `rfc1918_filter` bleibt an. Die Oberfläche nie ins Internet freigeben; Fernzugriff nur über WireGuard.

## Am Gerät zu prüfen
- `set_admin_password` fragt aus rpcd heraus wieder rpcd (`session login`). Das kann blockieren.
  Dann die Prüfung des alten Passworts anders lösen.
- Rechtevergabe: Standard-`/etc/config/rpcd` gibt `root` alle ACL-Gruppen. Bestätigen.
- `passwd` über `popen` und der Modulpfad `tppeak.*` für ucode.

## Repo
Öffentlich. Keine Schlüssel, Passwörter, Sicherungen, echten MAC- oder IP-Daten.
