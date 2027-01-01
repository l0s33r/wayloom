<div align="center">

<img src="web/public/favicon.svg" width="72" alt="Wayloom logo">

# wayloom

**A city, one walk at a time.**

A free, self-hosted walking atlas that makes city exploration feel personal.

**[Open Wayloom ↗](https://l0s33r.github.io/wayloom/)** · [Русский](README.ru.md) · [Deployment](docs/deployment.md) · [Architecture](docs/architecture.md)

</div>

```text
      start ────────○ landmark
         ·              ·
       ○ café         ○ park
          ············
         walks, not wishlists.
```

Wayloom takes a starting point, interests, local departure time and available minutes. It finds real OpenStreetMap places, computes actual pedestrian paths on a locally hosted Valhalla graph, and builds a diverse itinerary that fits the time budget. No LLM-generated attractions, invented reviews or subscription walls.

[![CI](https://github.com/l0s33r/wayloom/actions/workflows/ci.yml/badge.svg)](https://github.com/l0s33r/wayloom/actions/workflows/ci.yml) [![Real-data integration](https://github.com/l0s33r/wayloom/actions/workflows/integration.yml/badge.svg)](https://github.com/l0s33r/wayloom/actions/workflows/integration.yml)

## A real walk, not a mockup

![Wayloom desktop with a real walking route in Andorra la Vella](docs/desktop.webp)

A verified route from the [desktop and mobile integration test](https://github.com/l0s33r/wayloom/actions/runs/52620338610): 3.44 km, five stops, 2 h 41 min. The map, places and pedestrian graph are actual local OpenStreetMap-derived data, not a demo itinerary.

<details>
<summary>Mobile preview</summary>
<br><img src="docs/mobile.webp" width="390" alt="Wayloom running on a mobile viewport with map and walking itinerary">
</details>

## Lightweight static edition

**[Try it free in your browser](https://l0s33r.github.io/wayloom/).** No installation, account or server required. Find a city by name or country (English/Russian), choose a starting point, and build a real walk on a local pedestrian graph. 10 city centres are available: Saratov, Moscow, Andorra la Vella, Saint Petersburg, Istanbul, Berlin, Paris, London, Barcelona and Amsterdam (99,502 mapped places). Full coverage is listed in [the city catalog](pages-cities.json), with exact bounds and provenance. Each city is fetched on demand; the app never bundles the world or silently downloads other cities.

**Travel offline:** choose a city and press **Download city** while connected. The complete verified graph, local map archive and shared labels are saved in the browser; once it says *Available offline*, routes, maps, search, itinerary copy and GPX work without Internet. Install as a PWA from the browser menu (on iPhone: Share → Add to Home Screen). Browsers can evict data under storage pressure; test your download before leaving and keep a GPX backup. The Pages planner estimates departure in the selected city's local time and defaults to the last city opened.

The browser edition is a bounded catalog of city centres, not global live routing. To support any region, prepare your own city pack or run the full self-hosted Valhalla mode. See [GitHub Pages edition](docs/pages.md) for limits, data provenance and instructions. Map rendering needs WebGL; itineraries and GPX still work without it.

## The experience

- Map-first, mobile-friendly planner with English and Russian interfaces.
- Choose a city or mapped landmark, tap the map, or use your location with permission.
- Real walking route, visit durations, time budget, optional return to the start.
- Cultural sites, parks, cafés, restaurants, local shops, viewpoints and art.
- Conservative opening-hours parsing, known-free filter, wheelchair-aware routing.
- GPX export, itinerary copy, print, local saved walks, adjustable stop count, and shareable **settings** in a URL fragment.
- Same-origin local basemap, local place catalog, local routing; no runtime API keys or tracking.

## Get it running

Linux server, Docker + Compose. Prepare a real OSM PBF and compatible Protomaps PMTiles archive for the geographic coverage you want to serve:

```bash
cp .env.example .env
./scripts/prepare-data.sh /absolute/path/region.osm.pbf "Your actual region"
cp /absolute/path/basemap.pmtiles data/base.pmtiles
./scripts/install-map-assets.sh
docker compose up -d
```

For a regional all-in-one installer, see `scripts/bootstrap.sh REGION_PBF_URL "Coverage" "min_lon,min_lat,max_lon,max_lat"`. A deliberately confirmed planet mode is also available on suitable infrastructure.

See [deployment](docs/deployment.md) for official data download links, HTTPS, safe updates, attribution and verification. Coverage is determined by the datasets installed on your server. Regional extracts are practical; planet-wide maps and routing require a suitably sized host and a verified planet-scale import. No fake fallback itineraries ship.

## Development

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt -r requirements-engine.txt -r requirements-import.txt
npm ci
npm run build
python -m unittest discover -s tests -v
uvicorn app.main:app --no-proxy-headers --no-access-log
```

Configure `WAYLOOM_DATA` to a prepared dataset directory. To build graph and catalog locally, see `scripts/import_osm.py --help` and `scripts/build_graph.py --help`. The app works with a local Valhalla Actor or a private operator-configured Valhalla service. If data is not present, the API reports missing coverage.

## Data

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Basemap from [Protomaps](https://protomaps.com/); routing from [Valhalla](https://valhalla.github.io/valhalla/). Compact ODbL city packs are included in [data-packs](data-packs/); full regional and planet datasets are not included. Open map data is not a guarantee of prices, operating hours or safe/accessibility conditions. Check local signs.

Code: MIT. Map data and third-party packages retain their respective licences.
