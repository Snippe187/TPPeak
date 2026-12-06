#!/bin/sh
# Baut ein Image mit dem OpenWrt-19.07.10-ImageBuilder (ath79/tiny). NOCH NIE AUSGEFÜHRT.
# Aufruf: IMAGEBUILDER=/pfad/zum/imagebuilder sh build/build.sh
set -eu
: "${IMAGEBUILDER:?Pfad zum entpackten ImageBuilder (ath79/tiny, 19.07.10) setzen}"
PROFILE="${PROFILE:-tplink_tl-wa850re-v1}"
LIMIT=3997696

here=$(cd "$(dirname "$0")/.." && pwd)
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

cp -R "$here/files/." "$stage/"
mkdir -p "$stage/usr/share/tppeak"
cp "$here/VERSION" "$stage/usr/share/tppeak/VERSION"
chmod 755 "$stage/etc/uci-defaults/90-tppeak" "$stage"/usr/libexec/rpcd/tppeak*

packages=$(grep -v '^#' "$here/build/packages.txt" | tr '\n' ' ')
make -C "$IMAGEBUILDER" image PROFILE="$PROFILE" PACKAGES="$packages" FILES="$stage"

for f in "$IMAGEBUILDER"/bin/targets/ath79/tiny/*sysupgrade.bin; do
	size=$(wc -c < "$f")
	echo "$f: $size Bytes (Grenze $LIMIT)"
	[ "$size" -le "$LIMIT" ] || { echo "ZU GROSS" >&2; exit 1; }
done
