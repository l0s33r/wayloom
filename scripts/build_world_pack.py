#!/usr/bin/env python3
"""Materialize only the selected region of a range-readable OSM Geo-Object Bundle."""
from __future__ import annotations
import argparse, gzip, hashlib, json, math, os, subprocess, sys, tempfile
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parents[1]
DEFAULT_GOB="https://download.openplanetdata.com/osm/planet/gob/v1/planet-latest.osm.gob"
DEFAULT_MAP="https://latest.protomaps.com/v4.pmtiles"

def bounds(lat,lon,radius=5):
    if not (math.isfinite(lat) and math.isfinite(lon) and -85<lat<85 and -180<=lon<=180):raise ValueError("Invalid coordinates")
    dy=radius/111.32;dx=radius/(111.32*math.cos(math.radians(lat)))
    return [round(max(-180,lon-dx),6),round(max(-85,lat-dy),6),round(min(180,lon+dx),6),round(min(85,lat+dy),6)]

def run(args,*,out=None,timeout=120):
    r=subprocess.run(["prlimit","--fsize=600000000:600000000","--",*args],timeout=timeout,stdout=out or subprocess.DEVNULL,stderr=subprocess.PIPE)
    if r.returncode:raise RuntimeError(f"Map extract command failed ({r.returncode}): "+r.stderr.decode(errors="replace")[-500:])

def build(city, output, gol, pmtiles, gob=DEFAULT_GOB, map_source=DEFAULT_MAP, pbf=None):
    ident=city["id"]
    lat,lon=city["center"]
    bbox=bounds(lat,lon)
    ZoneInfo(city["timezone"])
    limit=",".join(str(x) for x in bbox)
    output.mkdir(parents=True,exist_ok=True)
    source="https://openplanetdata.com/datasets/openstreetmap/planet/" if pbf is None and gob==DEFAULT_GOB else "https://www.openstreetmap.org/copyright"
    with tempfile.TemporaryDirectory(prefix="work-",dir=output.parent) as temp:
        work=Path(temp)
        if pbf is None:
            gol_file=work/"region.gol";pbf=work/"region.osm.pbf"
            # IDs are necessary for actual intersections: never infer network topology from coincident coordinates.
            run([gol,"load",str(gol_file),gob,"--bbox="+limit,"--waynode-ids","--connections=2"])
            with pbf.open("wb") as out:run([gol,"query",str(gol_file),"*","--bbox="+limit,"--format=pbf"],out=out,timeout=45)
        run([sys.executable,str(ROOT/"scripts/build_city_pack.py"),str(pbf),"--out",str(work),"--id",ident,
             "--name",city["name"],"--name-ru",city["name_ru"],"--bbox="+limit,"--source",source],timeout=55)
        graph=work/"city.json.gz";payload=json.loads(gzip.decompress(graph.read_bytes()))
        nodes=len(payload["nodes"])//2;places=len(payload["places"])
        if not (100<=nodes<=800000 and places>=10 and graph.stat().st_size<=18_000_000 and len(payload["edges"])<=6_400_000):
            raise ValueError("Insufficient data or graph exceeds budget")
        # Validate start coverage independently before publishing.
        nearest=min((p for p in range(0,len(payload["nodes"]),2)),key=lambda i:(payload["nodes"][i]/1e6-lat)**2+(payload["nodes"][i+1]/1e6-lon)**2*math.cos(math.radians(lat))**2)
        if math.hypot((payload["nodes"][nearest]/1e6-lat)*111.32,(payload["nodes"][nearest+1]/1e6-lon)*111.32*math.cos(math.radians(lat)))>.15:raise ValueError("No mapped walking paths near city centre")
        archive=work/"base.pmtiles"
        run([pmtiles,"extract",map_source,str(archive),"--bbox="+limit,"--maxzoom=15","--download-threads=2"],timeout=100)
        run([pmtiles,"verify",str(archive)],timeout=30)
        if archive.stat().st_size>64_000_000:raise ValueError("Map too large")
        sha=lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
        ghash=sha(graph);mhash=sha(archive)
        meta={**city,"bounds":bbox,"source":payload["source"],"license":"ODbL-1.0","places":places,"nodes":nodes,
              "size":graph.stat().st_size,"sha256":ghash,"map_size":archive.stat().st_size,"map_sha256":mhash,
              "map_file":"base-"+mhash[:16]+".pmtiles","built_at":payload["built_at"]}
        os.replace(graph,output/"city.json.gz")
        os.replace(archive,output/meta["map_file"])
        marker=work/"meta.json";marker.write_text(json.dumps(meta,ensure_ascii=False));os.replace(marker,output/"meta.json")
        return meta

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("city",type=Path,help="JSON city metadata: id, names, centre, timezone")
    p.add_argument("--out",type=Path,required=True);p.add_argument("--gol",default="gol");p.add_argument("--pmtiles",default="pmtiles")
    p.add_argument("--gob",default=DEFAULT_GOB);p.add_argument("--map-source",default=DEFAULT_MAP);p.add_argument("--pbf",type=Path)
    a=p.parse_args();print(json.dumps(build(json.loads(a.city.read_text()),a.out,a.gol,a.pmtiles,a.gob,a.map_source,a.pbf),ensure_ascii=False))
