# Deploy Wayloom

Wayloom does not require a Google, Mapbox, OpenAI, or other paid API account. The application stores no user accounts, search histories or position data. Browser favourites are local only. It reads a prepared OSM place index and pedestrian graph from a read-only volume. The map is a local PMTiles file. Only Caddy is exposed to the Internet.

## 1. Choose coverage

The code is geography-agnostic. The **installed data** decides where users can search and route. Country/region extracts can suit a modest server. A full worldwide snapshot requires substantial storage, memory and build time; a low-cost VPS should not be advertised as having planet-wide pedestrian routing until the planet has actually been imported and tested. Plan for the data, not just the web application. Use matching dates and coverage for the catalog, graph, and base map.

- OpenStreetMap PBF: <https://planet.openstreetmap.org/> for the whole planet; <https://download.geofabrik.de/> for regional extracts. Download exactly the region you intend to serve; verify upstream checksum where provided.
- Basemap: download the matching PMTiles planet archive or use the official `pmtiles extract` command with a bounding box from a recent Protomaps archive. See <https://docs.protomaps.com/basemaps/downloads> and <https://docs.protomaps.com/guide/getting-started>. Do **not** hotlink the upstream archive at runtime.
- Glyphs and sprites: run the included install script. It fetches the official public asset repository and retains its licences.
- For planet-scale imports, prepare data on a high-memory machine and tune pyosmium's disk-backed location index (`--index-type`), Valhalla build parameters and disk capacity. Do not mix overlapping extracts into a graph without understanding Valhalla's import requirements.

## 2. Install on Linux

Alternatively use the all-in-one `scripts/bootstrap.sh` (regional PBF URL, coverage, matching bbox), which downloads and builds local data, extracts PMTiles, installs glyphs/sprites, then starts Compose. For deliberate planet import on a suitable host, `ALLOW_PLANET_IMPORT=1 ./scripts/bootstrap.sh --planet` is available. The planet PMTiles archive alone was approximately 140.6 GB on 29 December 2026; the PBF, working graph and indexes require substantially more. The script enforces a 500 GB free-space floor, not a complete sizing guarantee. Optional `PBF_SHA256` verifies an operator-supplied trusted upstream hash. Before running, set your domain in .env and validate memory/storage. If interrupted, inspect the incomplete files before retrying. Do not remove live data.


Install Docker Engine with Compose v2 and Git. Clone the repository and copy `.env.example` to `.env`. Set `SITE_ADDRESS=walks.example.org` after pointing DNS at your host (Caddy manages HTTPS automatically), or `SITE_ADDRESS=:80` for HTTP local testing. GPS on real devices requires HTTPS or localhost.

```sh
cp .env.example .env
./scripts/prepare-data.sh /absolute/path/region.osm.pbf "Your actual region"
cp /absolute/path/basemap.pmtiles data/base.pmtiles
./scripts/install-map-assets.sh
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1/api/config
```

The graph is built inside the same container path `/data` used in production. `data/` is mounted read-only at runtime, never committed to Git. Ensure the operator-owned files are readable by UID 10001. A public instance must have `catalog.places > 0` and `map_ready: true`, and you must test a known route in the region before advertising it. Missing data or no route returns an explicit error, never a placeholder itinerary. The API health check verifies process liveness, not whole geographic coverage.

Install map assets before starting the application because the static asset directory is mounted on startup. If changing the default address to a DNS name, check HTTPS from the deployed domain; the simple localhost curl example applies only to the :80 configuration.

The included app supports an optional operator-only `VALHALLA_URL` pointing to an authorised private Valhalla deployment. Leave it unset to use a local in-process Actor with the generated graph. Do not open the routing service externally or point it at public demonstration endpoints.

## 3. Operations

- Limit access to Docker and SSH; expose only TCP 80/443 at the firewall. The app drops Linux capabilities, runs as a non-root user, and has a read-only filesystem at runtime. It limits JSON request sizes, request rates and simultaneous route jobs. Do not set permissive forwarded-header trust when deploying the backend directly on a public port; Compose places it behind Caddy only.
- Set CPU and RAM limits after measuring the real extract and traffic. A planet graph is much larger than the regional smoke test. Horizontal scaling can use multiple read-only app replicas, each with its own local actor/cache and an edge per-client rate limiter.
- Rebuild into a **fresh** staged directory with the same /data path in an isolated builder. Verify place counts, routing and assets. Stop app, atomically switch staged/old directory names, recreate the app, and smoke-test before reopening. Preserve an old snapshot for rollback. Never overwrite active SQLite or graph tiles.
- Check Caddy and app health, available disk, latency, HTTP 429/503 and process memory. Do not store IP addresses or exact user coordinates in analytics by default. Back up only operator configuration; OSM data can be regenerated.
- Opening hours are conservative estimates from OSM tags. Complex schedules, holidays and missing data are not inferred. Wheelchair awareness is based on available OSM tags and Valhalla costing; do not claim perfect accessibility. The app does not invent star ratings, entry prices or transit availability.
- OSM data © OpenStreetMap contributors, ODbL 1.0; map is a Protomaps Produced Work. Preserve the visible attribution and upstream data/licence notices. Make the derived place index available under ODbL as required when operating publicly (for example via a separate licensed download or a clear contact/offer), retain data source and date. See <https://www.openstreetmap.org/copyright> and <https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ>. The application code is licensed separately.

## Check

```sh
docker compose logs --tail=80 app
docker compose ps
# Use a genuine name from your imported area, then coordinates from that result.
curl -fsS 'http://127.0.0.1/api/search?q=Andorra'
```

Review the mobile layout and perform a real route generation, then GPX export. No fake demo data ships or is displayed in the public app.
