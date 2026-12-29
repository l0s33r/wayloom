#!/usr/bin/env python3
"""Build a native Valhalla pedestrian graph from a local OSM PBF file."""
import argparse,json,subprocess
from pathlib import Path
import valhalla

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf",type=Path)
    parser.add_argument("--data",type=Path,required=True)
    args=parser.parse_args()
    if not args.pbf.is_file():raise SystemExit("OSM PBF not found")
    folder=args.data.resolve()
    folder.mkdir(parents=True,exist_ok=True)
    tiles=folder/"tiles"
    if tiles.exists() and any(tiles.iterdir()):
        raise SystemExit("Graph already exists; build into a fresh staging directory, then switch snapshots")
    tiles.mkdir(exist_ok=True)
    cfg=valhalla.get_config(tile_extract="",tile_dir=tiles,verbose=False)
    cfg["mjolnir"]["admin"]=str(folder/"admins.sqlite") if (folder/"admins.sqlite").exists() else ""
    cfg["mjolnir"]["timezone"]=str(folder/"tz_world.sqlite") if (folder/"tz_world.sqlite").exists() else ""
    cfg["mjolnir"]["traffic_extract"]=""
    cfg["mjolnir"]["transit_dir"]=""
    cfg["mjolnir"]["data_processing"]["use_admin_db"]=bool(cfg["mjolnir"]["admin"])
    cfg["service_limits"]["pedestrian"]["max_matrix_location_pairs"]=225
    conf=folder/"valhalla.json"
    conf.write_text(json.dumps(cfg,indent=2),encoding="utf-8")
    bin_path=Path(valhalla.__file__).resolve().parent/"bin"/"valhalla_build_tiles"
    subprocess.run([str(bin_path),"-c",str(conf),str(args.pbf.resolve())],check=True)
    if not any(tiles.rglob("*.gph")):raise SystemExit("No graph tiles generated")
    print("Graph built:",tiles)

if __name__=="__main__":main()
