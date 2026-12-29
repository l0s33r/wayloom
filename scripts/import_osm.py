#!/usr/bin/env python3
"""Build a read-only local catalog from licensed OpenStreetMap PBF extracts."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import sys
import os
import math
import osmium
from shapely import wkb
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.catalog import init_catalog,add_place

def classify(t):
    if t.get("access") in {"private","no","customers"} or t.get("disused")=="yes" or t.get("abandoned")=="yes":return None
    if t.get("place") in {"city","town","village","suburb","hamlet","neighbourhood"}:return "city"
    if t.get("tourism")=="viewpoint":return "views"
    if t.get("tourism") in {"museum","gallery"} or t.get("amenity") in {"theatre","arts_centre","planetarium"}:return "culture"
    if t.get("tourism")=="artwork" or t.get("artwork_type"):return "art"
    if t.get("leisure") in {"park","garden","nature_reserve"} or t.get("boundary")=="protected_area":return "parks"
    if t.get("historic") not in {None,"no","yes"} or t.get("tourism") in {"attraction","zoo","aquarium","theme_park"} or t.get("amenity")=="place_of_worship":return "sights"
    if t.get("amenity") in {"cafe","ice_cream"}:return "coffee"
    if t.get("amenity") in {"restaurant","fast_food","food_court","pub"}:return "food"
    if t.get("shop") in {"books","bakery","gift","craft","antiques","marketplace"} or t.get("amenity")=="marketplace":return "shops"
    return None

def clean(value,limit=250):
    if not value:return None
    return str(value).strip().replace("\x00","")[:limit] or None

class CatalogHandler(osmium.SimpleHandler):
    def __init__(self,conn):
        super().__init__()
        self.conn=conn
        self.factory=osmium.geom.WKBFactory()
        self.processed=0
    def save(self,tags,osm_id,lat,lon):
        name=clean(tags.get("name") or tags.get("name:en") or tags.get("name:ru"))
        cat=classify(tags)
        if not name or not cat or not math.isfinite(lat+lon) or not (-90<=lat<=90 and -180<=lon<=180):return
        detail=[]
        for key in ("addr:city","addr:street","addr:housenumber","cuisine"):
            v=clean(tags.get(key))
            if v:detail.append(v)
        prominence=int(bool(tags.get("wikipedia")))+int(bool(tags.get("wikidata")))+int(bool(tags.get("heritage")))
        add_place(self.conn,{"osm_id":osm_id,"name":name,"name_en":clean(tags.get("name:en")),"name_ru":clean(tags.get("name:ru")),
                         "category":cat,"lat":lat,"lon":lon,"hours":clean(tags.get("opening_hours"),400),
                         "fee":clean(tags.get("fee"),60),"wheelchair":clean(tags.get("wheelchair"),60),
                         "detail":", ".join(detail) or None,"prominence":prominence})
        self.processed+=1
        if self.processed%10000==0:self.conn.commit()
    def node(self,n):
        if classify(n.tags) and n.location.valid():
            self.save(n.tags,f"n{n.id}",n.location.lat,n.location.lon)
    def area(self,a):
        if not classify(a.tags) or not (a.tags.get("name") or a.tags.get("name:en") or a.tags.get("name:ru")):return
        try:
            geom=wkb.loads(self.factory.create_multipolygon(a),hex=True)
            p=geom.representative_point()
            self.save(a.tags,("w" if a.from_way() else "r")+str(a.orig_id()),p.y,p.x)
        except (RuntimeError,ValueError):pass

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf",type=Path,nargs="+")
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--coverage",required=True,help="Honest description of installed geographic coverage")
    parser.add_argument("--index-type",default="flex_mem",help="pyosmium location storage strategy for large extracts")
    args=parser.parse_args()
    args.out.parent.mkdir(parents=True,exist_ok=True)
    tmp=args.out.with_suffix(".building.sqlite")
    if tmp.exists():raise SystemExit(f"Remove previous incomplete import explicitly: {tmp}")
    db=sqlite3.connect(tmp)
    try:
        init_catalog(db)
        handler=CatalogHandler(db)
        for pbf in args.pbf:
            if not pbf.is_file():raise FileNotFoundError(pbf)
            print(f"Importing {pbf.name}",flush=True)
            handler.apply_file(str(pbf),locations=True,idx=args.index_type)
            db.commit()
        count=db.execute("SELECT COUNT(*) FROM place").fetchone()[0]
        if count==0:raise RuntimeError("The extract has no usable named places")
        for key,val in {"coverage":args.coverage,"places":str(count),"source":"OpenStreetMap (ODbL 1.0)","imported_at":datetime.now(timezone.utc).isoformat(),"extracts":", ".join(p.name for p in args.pbf)}.items():
            db.execute("INSERT INTO metadata VALUES (?,?)",(key,val))
        db.commit()
        if db.execute("PRAGMA quick_check").fetchone()[0]!="ok":raise RuntimeError("Catalog failed integrity check")
        db.close(); os.replace(tmp,args.out)
        print(f"Imported {count:,} named places to {args.out}")
    finally:
        try:db.close()
        except Exception:pass

if __name__=="__main__":main()
