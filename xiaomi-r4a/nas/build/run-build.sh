#!/bin/sh
# Läuft im ImageBuilder-Container: baut über build/build.sh und meldet die Größen.
[ -f /.dockerenv ] && [ -d /src/files ] || { echo "Abbruch: nur im Bau-Container ausführen."; exit 1; }

cd /builder || { echo "ERGEBNIS: /builder fehlt"; exit 1; }
# Manche ImageBuilder-Images laden sich erst über setup.sh nach.
if [ ! -f Makefile ] && [ -f setup.sh ]; then
	sh setup.sh || { echo "ERGEBNIS: setup.sh fehlgeschlagen"; exit 1; }
fi

if ! FORCE_UNSAFE_CONFIGURE=1 IMAGEBUILDER=/builder sh /src/build/build.sh; then
	echo "ERGEBNIS: Bau fehlgeschlagen"
	exit 1
fi

result=/builder/bin/targets/ramips/mt7621
mkdir -p /out/image
cp "$result"/*"$PROFILE"* "$result"/*.manifest "$result"/sha256sums /out/image/ 2>/dev/null

echo "== Dateien (Bytes)"
for f in /out/image/*; do echo "$(wc -c < "$f") $(basename "$f")"; done
echo "Obergrenze Sysupgrade-Image laut OpenWrt 25.12.6: v1 15204352, v2 15138816 Bytes"
if ls /out/image/*sysupgrade.bin >/dev/null 2>&1; then
	echo "ERGEBNIS: Image gebaut. NICHT flashen."
else
	echo "ERGEBNIS: kein Sysupgrade-Image entstanden"
	exit 1
fi
