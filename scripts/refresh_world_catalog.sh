#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl --fail --location --retry 2 --max-time 90 https://download.geonames.org/export/dump/cities500.zip -o "$tmp/cities500.zip"
curl --fail --location --retry 2 --max-time 30 https://download.geonames.org/export/dump/countryInfo.txt -o "$tmp/countryInfo.txt"
python scripts/build_world_catalog.py "$tmp/cities500.zip" "$tmp/countryInfo.txt" --out web/public/world
