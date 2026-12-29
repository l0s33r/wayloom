#!/usr/bin/env python3
"""Build a compact ODbL city pack for browser-local OSM pedestrian routing."""
from __future__ import annotations
import argparse,gzip,json,math,sqlite3
from pathlib import Path
from datetime import datetime,timezone
import sys
import osmium
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.catalog import init_catalog,distance_km
from scripts.import_osm import CatalogHandler

# A deliberately conservative foot profile. Walking access is not inferred from car routing.
WALK={"footway","pedestrian","living_street","residential","unclassified","service","path","steps","track","tertiary","road"}
BUSY={"primary","secondary","trunk","primary_link","secondary_link","trunk_link","tertiary_link"}
ALLOW={"yes","designated","permissive","official"}
DENY={"no","private","customers","military","destination","permit","delivery"}
ROUGH={"ground","dirt","earth","mud","sand","gravel","unpaved","grass","cobblestone","sett"}
def walking_flags(t):
    h=t.get("highway")
    foot=t.get("foot")
    access=t.get("access")
    # Conditional permissions cannot be safely evaluated by this small offline profile.
    if any(t.get(k) for k in ("foot:conditional","access:conditional","oneway:foot:conditional")):return 0
    if foot in DENY or foot=="use_sidepath" or (access in DENY and foot not in ALLOW):return 0
    if t.get("motorroad")=="yes" or h in {"motorway","motorway_link","construction","proposed","raceway","busway"}:return 0
    if h in BUSY:
        if foot not in ALLOW and t.get("sidewalk") not in {"yes","both","left","right"} and t.get("sidewalk:both")!="yes":return 0
    elif h=="cycleway":
        if foot not in ALLOW:return 0
    elif h not in WALK:return 0
    if t.get("service") in {"driveway","parking_aisle","drive-through"} and foot not in ALLOW:return 0
    if t.get("sac_scale") not in {None,"hiking"}:return 0
    flags=3
    if t.get("oneway:foot") in {"yes","1","true"}:flags=1
    elif t.get("oneway:foot")=="-1":flags=2
    if h=="steps":flags|=4
    if t.get("surface") in ROUGH or h=="track":flags|=8
    if t.get("wheelchair")=="no" or h=="steps":flags|=16
    return flags

class CityCatalog(CatalogHandler):
    def __init__(self,conn,bounds):
        super().__init__(conn);self.bounds=bounds
    def save(self,tags,osm_id,lat,lon):
        west,south,east,north=self.bounds
        if south<=lat<=north and west<=lon<=east:super().save(tags,osm_id,lat,lon)

class FootGraph(osmium.SimpleHandler):
    def __init__(self,bounds):
        super().__init__();self.bounds=bounds;self.ids={};self.nodes=[];self.edges=[];self.restricted=set()
    def node(self,n):
        t=n.tags
        if t.get("foot") in DENY or (t.get("access") in DENY and t.get("foot") not in ALLOW) or t.get("foot:conditional") or t.get("access:conditional"):
            self.restricted.add(n.id)
        elif t.get("barrier") in {"wall","fence","hedge","retaining_wall","jersey_barrier","block","gate","lift_gate","swing_gate","turnstile"} and t.get("foot") not in ALLOW and t.get("access") not in ALLOW:
            self.restricted.add(n.id)
    def index(self,n):
        if not n.location.valid() or n.ref in self.restricted:return None
        lat,lon=n.location.lat,n.location.lon
        w,s,e,nn=self.bounds
        if not (s<=lat<=nn and w<=lon<=e):return None
        i=self.ids.get(n.ref)
        if i is None:
            i=len(self.nodes)//2;self.ids[n.ref]=i;self.nodes.extend((round(lat*1e6),round(lon*1e6)))
        return i
    def way(self,w):
        f=walking_flags(w.tags)
        if not f:return
        prev=None
        for n in w.nodes:
            j=self.index(n)
            if j is not None and prev is not None and j!=prev:
                p1=(self.nodes[prev*2]/1e6,self.nodes[prev*2+1]/1e6);p2=(self.nodes[j*2]/1e6,self.nodes[j*2+1]/1e6)
                length=round(distance_km(p1,p2)*10000)
                if 0<length<250000: self.edges.extend((prev,j,length,f))
            prev=j

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("pbf",type=Path);p.add_argument("--out",type=Path,required=True)
    p.add_argument("--id",required=True);p.add_argument("--name",required=True);p.add_argument("--name-ru",required=True)
    p.add_argument("--bbox",required=True,help="west,south,east,north")
    p.add_argument("--source",required=True,help="Public OSM source for ODbL attribution")
    a=p.parse_args()
    bounds=list(map(float,a.bbox.split(",")))
    assert len(bounds)==4 and bounds[0]<bounds[2] and bounds[1]<bounds[3],"Invalid bounds"
    a.out.mkdir(parents=True,exist_ok=True)
    c=sqlite3.connect(":memory:");init_catalog(c)
    CityCatalog(c,bounds).apply_file(str(a.pbf),locations=True)
    c.row_factory=sqlite3.Row
    places=[dict(r) for r in c.execute("SELECT osm_id,name,name_en,name_ru,category,lat,lon,hours,fee,wheelchair,detail,prominence FROM place")]
    c.close()
    g=FootGraph(bounds);g.apply_file(str(a.pbf),locations=True)
    if len(places)<10 or len(g.edges)<100:raise RuntimeError("Insufficient real city data")
    # Compact away isolated nodes left by clipped ways.
    used=set()
    for i in range(0,len(g.edges),4):used.add(g.edges[i]);used.add(g.edges[i+1])
    remap={old:new for new,old in enumerate(sorted(used))}
    nodes=[v for old in sorted(used) for v in g.nodes[2*old:2*old+2]]
    for i in range(0,len(g.edges),4):g.edges[i]=remap[g.edges[i]];g.edges[i+1]=remap[g.edges[i+1]]
    payload={"version":1,"id":a.id,"name":a.name,"name_ru":a.name_ru,"bounds":bounds,
        "source":a.source,"license":"ODbL-1.0","attribution":"© OpenStreetMap contributors",
        "built_at":datetime.now(timezone.utc).isoformat(),"places":places,"nodes":nodes,"edges":g.edges}
    dest=a.out/"city.json.gz"
    with gzip.open(dest,"wt",encoding="utf-8",compresslevel=9) as f:json.dump(payload,f,ensure_ascii=False,separators=(",",":"))
    print(json.dumps({"id":a.id,"places":len(places),"nodes":len(nodes)//2,"edges":len(g.edges)//4,"size":dest.stat().st_size,"bounds":bounds}))
if __name__=="__main__":main()
