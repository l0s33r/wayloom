# Licensed real-data integration fixture

`andorra.osm.pbf` is a pinned public OpenStreetMap regional extract obtained from
[Geofabrik Andorra](https://download.geofabrik.de/europe/andorra-latest.osm.pbf)
on 1 January 2027 (source HTTP Last-Modified: 1 January 2027 00:02:56 UTC).
It is not synthetic or modified with fabricated roads.

- Data copyright © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- Database license: [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), separate from the repository's MIT software license
- Size: 3,507,973 bytes
- SHA-256: `de5fd75985a2a961d38c30a4ed8d0d72e2b9684a205bd8238e6ea7401d1088e6`
- Verified locally: 501,809 nodes, 26,824 ways, 848 relations; no contributor UID, user name or changeset fields populated; catalog imports 612 named places.

This 3.4 MiB fixture prevents CI's real-data import and Valhalla graph
construction from failing when the upstream download is intermittently unavailable.
CI verifies the checksum before each import, builds the graph from scratch,
checks a real route, and tests the actual server UI (the public basemap is a separate
cached open-data artifact). The raw fixture is never bundled into the Pages app.

To refresh intentionally, download a suitable public Geofabrik extract, verify its
provenance/checksum, update this record and the CI checksum, rerun the importer,
native engine and browser smoke tests, and commit the new snapshot. Do not
substitute a synthetic graph to make integration tests pass.
