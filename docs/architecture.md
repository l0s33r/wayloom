# Architecture

The main product loop is intentionally small: pick a start, time, interests and pace; receive a walking itinerary with real route geometry and time estimates. Optional loop, known-free-only and wheelchair-aware controls are explicit. Export GPX, print, save locally or share reproducible settings via an opt-in URL fragment.

Data flow: OSM PBF → pyosmium/Shapely, named places and polygon representative points → read-only SQLite FTS5 + RTree catalog. OSM PBF → native Valhalla graph. Protomaps → local PMTiles and local glyphs/sprites. UI (Vite + MapLibre) → same-origin FastAPI → catalog search + bounded candidate selection → Valhalla pedestrian matrix → diverse beam search under time/opening-hour constraints → exact multi-leg route → budget revalidation. The route geometry is returned as GeoJSON coordinates, not straight-line guesses.

Search matches local place names (including English and Russian where tagged) and mapped landmarks; choose a precise start by clicking the map or using HTTPS geolocation. It is not a full street-address geocoder. OSM fee and wheelchair tagging is incomplete; absence is unknown, never silently free/accessible. Unsupported opening-hours syntax yields unknown.

The native Actor is lazily opened once per server process and protected by a lock. A bounded semaphore bounds planning work; no arbitrary user-supplied network URLs are accepted. Search and route requests are ephemeral; no database writes or login. The planner will fail visibly if the catalog or graph does not cover the chosen area.

Data imports are an operator-controlled deployment step and region-independent, not bundled fake content. Full planet scale and multi-instance throughput require capacity planning, load testing and a staged data build.
