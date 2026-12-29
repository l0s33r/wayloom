# Lightweight GitHub Pages edition

The Pages edition runs without a backend, account or external map/routing API. Choose an installed city; only that city's compressed open pedestrian graph and place list are fetched, and the basemap is served as a local PMTiles archive. Routes and searches are computed by a dedicated Web Worker on the user's device. GPX, saved walks, language selection and shared settings remain available. No fabricated route segments or automatic cross-city routing are used.

Initial **coverage is explicitly limited** to central Saratov, central Moscow and Andorra la Vella/the surrounding extract. The graph packs are 0.46 MB, 3.88 MB and 1.29 MB (compressed). Map archives add a few to tens of MB per city, fetched via byte ranges where supported; if the host cannot serve ranges a compact city archive is downloaded once. The entire world is not bundled. Data does not need to be updated in the user's browser until a city is selected or the published snapshot changes.

The static profile is conservative: it uses the mapped OSM network, explicit pedestrian access tags, directions, barriers and basic surface/stair costs. It is not the full Valhalla engine. Arrival times are estimates, and complex opening-hours/conditional access tags are handled conservatively. Verify local conditions, ticketed access and crossing rules. Full self-hosted mode retains native Valhalla and supports any imported region or the whole planet with sufficient infrastructure.

## Add a city

Obtain a lawful regional OSM PBF from a public extract provider (do not mass-query volunteer services). Select a reasonable urban bounding box. Build a gzip pack with:

```sh
python scripts/build_city_pack.py ./city.osm.pbf --out ./staging/city --id city --name "City" --name-ru "Город" --bbox=west,south,east,north --source https://your-public-extract-source.example/
```

Record its exact bounds, centre, counts, source, timestamp, compressed file size and SHA-256 in `pages-cities.json`. Place it in `data-packs/city.json.gz`. Add provenance in `data-packs/LICENSE-DATA.md`. Make sure the centre is a valid publicly accessible pedestrian starting point, run the real graph tests, and extend the coverage tests. GitHub Actions builds a bounding-box PMTiles extract and hosts that alongside the city pack. Keep the published archive below the Pages size limits. Use a self-hosted data/CDN architecture for hundreds of cities or global scale.

## Build and publish

```sh
npm ci
node --test tests/static-routing.test.js
npm run build:pages
python scripts/build_pages.py --pmtiles /path/to/pmtiles
```

Requires local map assets under `data/map-assets` (use `scripts/install-map-assets.sh`). The output uses `/wayloom/` as the GitHub project Pages base. The Deploy Wayloom Pages workflow stages data, verifies actual browser maps, local routing and GPX on desktop/mobile, and publishes **only after tests pass**.

Data © OpenStreetMap contributors (ODbL), Protomaps basemap CC0 Produced Work/ODbL. Derived city graph packs published under ODbL 1.0; see the data license and manifest.
