#!/usr/bin/env bash
# Install official static font and sprite assets; no third-party runtime calls.
set -euo pipefail
cd "$(dirname "$0")/.."
dest="$PWD/data/map-assets"
[[ ! -e "$dest" ]] || { echo "Map assets already present; use a staging directory for an update." >&2; exit 2; }
mkdir -p data
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
# The Protomaps docs describe this repository as the source for self-hosted fonts/sprites.
git clone --depth 1 --filter=blob:none --sparse https://github.com/protomaps/basemaps-assets.git "$tmp/assets"
git -C "$tmp/assets" sparse-checkout set fonts sprites
mkdir "$dest"
cp -R "$tmp/assets/fonts" "$tmp/assets/sprites" "$dest/"
test -f "$dest/sprites/v4/light.json"
echo "Installed local map fonts and sprites."
