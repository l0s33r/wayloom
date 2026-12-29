#!/usr/bin/env bash
# Run in project root. Import a real OSM data snapshot and build the real pedestrian graph.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# -ne 2 ]]; then
  echo "Usage: $0 PATH_TO_LOCAL_OSM_PBF 'Coverage description'" >&2; exit 2
fi
input="$(realpath "$1")"
[[ -f "$input" ]] || { echo "PBF not found" >&2; exit 2; }
# Never replace a live graph silently. Keep the existing snapshot until verified.
if [[ -f data/catalog.sqlite || -d data/tiles ]]; then
  echo "A graph or catalog already exists. See docs/deployment.md for safe staging and updates." >&2; exit 2
fi
mkdir -p data
docker compose build app
# Builder executes as host user so files are readable and owned by the operator.
docker compose run --rm --no-deps --user "$(id -u):$(id -g)" -v "$input:/input/region.osm.pbf:ro" -v "$PWD/data:/data:rw" --entrypoint python app scripts/import_osm.py /input/region.osm.pbf --out /data/catalog.sqlite --coverage "$2" --index-type "${OSM_INDEX_TYPE:-flex_mem}"
docker compose run --rm --no-deps --user "$(id -u):$(id -g)" -v "$input:/input/region.osm.pbf:ro" -v "$PWD/data:/data:rw" --entrypoint python app scripts/build_graph.py /input/region.osm.pbf --data /data
echo 'Catalog and pedestrian graph built. Install the matching PMTiles basemap and map assets before opening public access.'
