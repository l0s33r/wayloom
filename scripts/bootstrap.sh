#!/usr/bin/env bash
# One-time data preparation and deployment. Use official open dataset URLs.
set -euo pipefail
cd "$(dirname "$0")/.."
usage() {
  cat <<'HELP'
Usage:
  ./scripts/bootstrap.sh REGION_PBF_URL "Coverage" [MINLON,MINLAT,MAXLON,MAXLAT]
  ./scripts/bootstrap.sh --planet

The optional bbox extracts only the corresponding basemap area.
No bbox downloads the entire global PMTiles archive. For a regional deployment,
always provide a bbox. --planet requires ALLOW_PLANET_IMPORT=1 after you have
sized the server; it deliberately downloads and builds very large datasets.

Environment:
  OSM_INDEX_TYPE  pyosmium location storage strategy (tune for planet imports)
  BASEMAP_URL  defaults to the current Protomaps v4 archive
  PMTILES_BIN  optional installed pmtiles CLI path for non-x86_64 Linux
  SITE_ADDRESS from .env (configure DNS/TLS before public access)
HELP
}
if [[ ${1:-} == --planet ]]; then
  [[ ${ALLOW_PLANET_IMPORT:-0} == 1 ]] || { usage; exit 2; }
  pbf_url=https://planet.openstreetmap.org/pbf/planet-latest.osm.pbf
  coverage="Worldwide OSM planet snapshot"
  bbox=""
elif [[ $# == 3 ]]; then
  pbf_url="$1"; coverage="$2"; bbox="$3"
  [[ "$pbf_url" == https://* ]] || { echo "Use an HTTPS OSM extract URL" >&2; exit 2; }
  [[ "$bbox" =~ ^-?[0-9]+([.][0-9]+)?,-?[0-9]+([.][0-9]+)?,-?[0-9]+([.][0-9]+)?,-?[0-9]+([.][0-9]+)?$ ]] || { usage; exit 2; }
else
  usage; exit 2
fi
command -v docker >/dev/null || { echo "Docker Engine and Compose are required." >&2; exit 2; }
command -v curl >/dev/null || { echo "curl is required." >&2; exit 2; }
command -v git >/dev/null || { echo "git is required." >&2; exit 2; }
[[ ! -f data/catalog.sqlite && ! -d data/tiles && ! -f data/base.pmtiles && ! -e data/map-assets ]] || { echo "Data already installed; stage a new snapshot instead." >&2; exit 2; }
mkdir -p data .downloads
if [[ ! -f .env ]]; then cp .env.example .env; fi
if [[ -z "$bbox" ]]; then
  free_kb=$(df -Pk . | awk 'END{print $4}')
  if [[ "$free_kb" -lt 500000000 ]]; then
    echo "Planet import requires substantial storage; even 500 GB free is only a conservative preflight floor, not a capacity guarantee." >&2; exit 2
  fi
fi
curl --fail --location --proto '=https' --retry 2 "$pbf_url" -o .downloads/region.osm.pbf.part
mv .downloads/region.osm.pbf.part .downloads/region.osm.pbf
if [[ -n ${PBF_SHA256:-} ]]; then echo "${PBF_SHA256}  .downloads/region.osm.pbf" | sha256sum --check; fi
base_url="${BASEMAP_URL:-https://latest.protomaps.com/v4.pmtiles}"
[[ "$base_url" == https://* ]] || { echo "Basemap must be HTTPS" >&2; exit 2; }
if [[ -n "$bbox" ]]; then
  bin="${PMTILES_BIN:-}"
  if [[ -z "$bin" ]]; then
    [[ "$(uname -m)" == x86_64 && "$(uname -s)" == Linux ]] || { echo "Install the official pmtiles executable and set PMTILES_BIN" >&2; exit 2; }
    curl --fail --location --proto '=https' --retry 2 https://github.com/protomaps/go-pmtiles/releases/download/v1.31.2/go-pmtiles_1.31.2_Linux_x86_64.tar.gz -o .downloads/pmtiles.tgz
    echo "3ed7dbf4ec2e6dfe5e25b6f70d1ffc932729f93c86db353bf514dd71010a312f  .downloads/pmtiles.tgz" | sha256sum --check
    tar -xzf .downloads/pmtiles.tgz -C .downloads pmtiles
    bin="$PWD/.downloads/pmtiles"
  fi
  "$bin" extract "$base_url" data/base.pmtiles.part --bbox="$bbox" --maxzoom=15 --download-threads=2
else
  curl --fail --location --proto '=https' --retry 2 "$base_url" -o data/base.pmtiles.part
fi
mv data/base.pmtiles.part data/base.pmtiles
./scripts/install-map-assets.sh
./scripts/prepare-data.sh .downloads/region.osm.pbf "$coverage"
docker compose up -d
echo "Check /api/config and generate a real route before advertising the deployment."
