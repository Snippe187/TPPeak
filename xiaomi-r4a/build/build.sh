#!/bin/sh
# Baut ein Image mit dem offiziellen OpenWrt ImageBuilder (Linux oder WSL). NOCH NIE AUSGEFÜHRT.
# Aufruf: IMAGEBUILDER=/pfad/zum/imagebuilder PROFILE=<profil> sh build/build.sh
# PROFILE absichtlich ohne Standardwert: v1 und v2 brauchen verschiedene Images.
set -eu
: "${IMAGEBUILDER:?Pfad zum entpackten ImageBuilder (ramips/mt7621) setzen}"
: "${PROFILE:?xiaomi_mi-router-4a-gigabit oder xiaomi_mi-router-4a-gigabit-v2, vorher Hardware prüfen}"

here=$(cd "$(dirname "$0")/.." && pwd)
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

cp -R "$here/files/." "$stage/"
mkdir -p "$stage/usr/share/tppeak"
cp "$here/VERSION" "$stage/usr/share/tppeak/VERSION"
chmod 755 "$stage/etc/uci-defaults/90-tppeak"

packages=$(grep -v '^#' "$here/build/packages.txt" | tr '\n' ' ')
make -C "$IMAGEBUILDER" image PROFILE="$PROFILE" PACKAGES="$packages" FILES="$stage"
