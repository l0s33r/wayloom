# Lightweight GitHub Pages edition

The Pages edition runs without a backend, account or external map/routing API. It calculates up to four distinct itineraries with different stop sets for the same preferences, rather than replaying preset walks. Choose an installed city; only that city's compressed open pedestrian graph and place list are fetched, and the basemap is served as a local PMTiles archive. Routes and searches are computed by a dedicated Web Worker on the user's device. GPX, saved walks, language selection and shared settings remain available. No fabricated route segments or automatic cross-city routing are used.

See [the live catalog source](../pages-cities.json) for exact installed city centres, geographic bounds, time zones, graph checksums and dates, and [data licensing](../data-packs/LICENSE-DATA.md). Coverage is bounded to the 16 installed centres and never silently expanded with fabricated geometry. The separately generated GeoNames world directory is country-sharded; it indicates whether a selected place can actually be routed in the current edition. [World server](world.md) prepares additional city data on request. Only the selected graph and required map byte ranges are fetched online. On hosts without ranges, the bounded archive is fetched whole. The total repository/Pages artifact is not the end user's download size.

## Offline and installation

While online, choose **Download city** for an explicit, size-labelled download. Wayloom integrity-checks the graph, full city archive and shared glyph/sprite bundle with SHA-256 before marking them offline-ready. The service worker caches the app shell and the chosen data in separate caches; it never precaches other city graphs. Complete downloads survive reload, and cached byte ranges serve the map without a network. City data can be removed independently or all at once; saved walks are not deleted by clearing maps. Updated data can require a fresh download. Browser-managed storage can be evicted, so check the ready indicator before leaving. No accounts or server-side geolocation requests.

Install through the browser's app menu where supported. On iOS use Safari → Share → Add to Home Screen. A secure context, service worker, Cache Storage and gzip decompression support are required for offline mode; otherwise Wayloom still works online.

The route starts at a mapped pedestrian node. If a nearby isolated fragment is unsuitable for a walk, the planner can select a connected walking node within 150 m and explicitly report the distance from the requested start; it never invents a connecting segment. Stops are mapped places near the real mapped network, not verified door-to-door navigation.

The static profile is conservative: it uses the mapped OSM network, explicit pedestrian access tags, directions, barriers and basic surface/stair costs. It is not the full Valhalla engine. Arrival times are estimates, and complex opening-hours/conditional access tags are handled conservatively. Verify local conditions, ticketed access and crossing rules. Full self-hosted mode retains native Valhalla and supports any imported region or the whole planet with sufficient infrastructure.

## Add a city

Obtain a lawful regional OSM PBF from a public extract provider (do not mass-query volunteer services). Select a reasonable urban bounding box. Build a gzip pack with:

```sh
python scripts/build_city_pack.py ./city.osm.pbf --out ./staging/city --id city --name "City" --name-ru "Город" --bbox=west,south,east,north --source https://your-public-extract-source.example/
```

For repeatable imports, use `scripts/expand_catalog.py` with a JSON array of city IDs, EN/RU names, country, timezone, exact bounds and centre, and source. See `scripts/city-expansion.json` for examples. Download only the relevant licensed regional PBFs yourself; the script reads local files and does not call any map APIs:

```sh
python scripts/expand_catalog.py scripts/city-expansion.json --input ./data/pages-input --only saint-petersburg istanbul --jobs 2
```

For providers other than BBBike, set `pbf` (local filename only) and `source` (HTTPS provenance) rather than `source_city`. The helper writes the compressed data and its manifest metadata. Add provenance in `data-packs/LICENSE-DATA.md`. Make sure the centre is a valid publicly accessible pedestrian starting point, run the real graph tests, and extend the coverage tests. GitHub Actions builds a bounding-box PMTiles extract and hosts that alongside the city pack. Keep the published archive below the Pages size limits. Use a self-hosted data/CDN architecture for hundreds of cities or global scale.

## Build and publish

```sh
./scripts/refresh_world_catalog.sh
npm ci
node --test tests/static-routing.test.js
npm run build:pages
python scripts/build_pages.py --pmtiles /path/to/pmtiles
```

Requires local map assets under `data/map-assets` (use `scripts/install-map-assets.sh`). The output uses `/wayloom/` as the GitHub project Pages base. The Deploy Wayloom Pages workflow stages data, verifies actual browser maps, city search/switching, local routing, GPX on desktop/mobile and a downloaded city after an offline reload. Pull requests run the same build/smoke checks without publishing; the main branch publishes **only after tests pass**.

Data © OpenStreetMap contributors (ODbL), Protomaps basemap CC0 Produced Work/ODbL. Derived city graph packs published under ODbL 1.0; see the data license and manifest.
