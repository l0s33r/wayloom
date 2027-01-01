"""Read-only, local OSM point-of-interest catalog."""
from __future__ import annotations
import math
import time
import sqlite3
from pathlib import Path
from contextlib import contextmanager

CATEGORIES = {
    "culture": 40, "sights": 20, "parks": 25, "views": 20,
    "coffee": 25, "food": 45, "shops": 20, "art": 25,
}
SCHEMA = """
CREATE TABLE place (
  rowid INTEGER PRIMARY KEY, osm_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, name_en TEXT, name_ru TEXT, category TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL, hours TEXT, fee TEXT, wheelchair TEXT,
  detail TEXT, prominence INTEGER NOT NULL DEFAULT 0
);
CREATE VIRTUAL TABLE geo USING rtree(rowid,minlat,maxlat,minlon,maxlon);
CREATE VIRTUAL TABLE search USING fts5(name,name_en,name_ru,content='place',content_rowid='rowid',tokenize='unicode61 remove_diacritics 2',prefix='2 3 4');
CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
"""

def distance_km(a: tuple[float,float], b: tuple[float,float]) -> float:
    x, y = map(math.radians, a)
    xx, yy = map(math.radians, b)
    d = math.sin((xx-x)/2)**2 + math.cos(x)*math.cos(xx)*math.sin((yy-y)/2)**2
    return 6371.009 * 2 * math.asin(min(1, math.sqrt(d)))

@contextmanager
def connect(path: Path):
    # URI escapes avoid accidentally opening a different database.
    uri = path.resolve().as_uri() + "?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=2)
    conn.row_factory = sqlite3.Row
    deadline=time.monotonic()+3
    conn.set_progress_handler(lambda: int(time.monotonic()>deadline), 10000)
    try:
        yield conn
    finally:
        conn.close()

def init_catalog(conn):
    conn.executescript(SCHEMA)

def add_place(conn, data):
    keys = ("osm_id","name","name_en","name_ru","category","lat","lon","hours","fee","wheelchair","detail","prominence")
    vals = [data.get(k, 0 if k=="prominence" else None) for k in keys]
    cur = conn.execute("INSERT OR IGNORE INTO place ("+",".join(keys)+") VALUES ("+",".join("?" for _ in keys)+")", vals)
    if cur.rowcount:
        i = cur.lastrowid
        conn.execute("INSERT INTO geo VALUES (?,?,?,?,?)",(i,data["lat"],data["lat"],data["lon"],data["lon"]))
        conn.execute("INSERT INTO search(rowid,name,name_en,name_ru) VALUES (?,?,?,?)",(i,data["name"],data.get("name_en"),data.get("name_ru")))

def search_places(path: Path, query: str, lat=None, lon=None):
    words = ["".join(c for c in w if c.isalnum()) for w in query.split()][:8]
    words = [w for w in words if w]
    if not words:
        return []
    term = " AND ".join('"'+w+'"*' for w in words)
    with connect(path) as conn:
        rows = [dict(r) for r in conn.execute(
            "SELECT p.* FROM search s JOIN place p ON p.rowid=s.rowid WHERE search MATCH ? "
            "ORDER BY CASE WHEN p.category='city' THEN 0 ELSE 1 END,bm25(search) LIMIT 60",(term,))]
    if lat is not None and lon is not None:
        rows.sort(key=lambda r:(distance_km((lat,lon),(r['lat'],r['lon'])),r["category"]!="city"))
    return rows[:12]

def candidates(path: Path, lat:float, lon:float, radius:float, categories:list[str],
               free_only:bool, excluded:set[str], wheelchair:bool, lang:str):
    dlat = min(radius/111.2, 180)
    dlon = min(radius/max(111.2*math.cos(math.radians(lat)),.1),180)
    lo, hi = lon-dlon, lon+dlon
    if lo < -180:
        bounds=[(lo+360,180),(-180,hi)]
    elif hi > 180:
        bounds=[(lo,180),(-180,hi-360)]
    else:
        bounds=[(lo,hi)]
    values=[]
    with connect(path) as conn:
        for cat in categories:
            for a,b in bounds:
                rows = conn.execute(
                    "SELECT p.* FROM geo g JOIN place p ON p.rowid=g.rowid "
                    "WHERE g.maxlat>=? AND g.minlat<=? AND g.maxlon>=? AND g.minlon<=? "
                    "AND category=? AND (?=0 OR fee='no') AND (?=0 OR wheelchair='yes') "
                    "ORDER BY (p.lat-?)*(p.lat-?)+(p.lon-?)*(p.lon-?) * ? LIMIT 160",
                    (lat-dlat,lat+dlat,a,b,cat,int(free_only),int(wheelchair),lat,lat,lon,lon,math.cos(math.radians(lat))**2))
                values.extend(dict(r) for r in rows)
    # Dedupe OSM node/area representations with near-identical names.
    seen={}
    by_cat={c:[] for c in categories}
    for r in sorted(values,key=lambda r:distance_km((lat,lon),(r["lat"],r["lon"]))):
        dist=distance_km((lat,lon),(r["lat"],r["lon"]))
        r["name"] = r.get("name_"+lang) or r["name"]
        key=r["name"].casefold()
        coords=(r["lat"],r["lon"])
        if dist>radius or dist<.015 or r["osm_id"] in excluded: continue
        if any(distance_km(coords,other)<.08 for other in seen.get(key,())):continue
        seen.setdefault(key,[]).append(coords)
        r["distance"] = dist
        # Real POI prominence tags, not invented star ratings.
        r["score"] = 1.0 + min(r["prominence"],3)*.35 - min(dist/radius,1)*.35
        by_cat[r["category"]].append(r)
    for arr in by_cat.values():
        arr.sort(key=lambda r:(-r["score"],r["distance"],r["osm_id"]))
    # Balanced categories and geographic diversity with a bounded 25x25
    # routing matrix including the origin. Favor prominent places but avoid
    # sampling only a single dense block when other places are nearby.
    selected=[]
    chosen={c:[] for c in categories}
    pools={c:by_cat[c][:70] for c in categories}
    while len(selected)<24:
        remaining=False
        for c in categories:
            pool=pools[c]; existing=chosen[c]
            if not pool:continue
            remaining=True
            def spread(place):
                if not existing:return place["score"]
                nearest=min(distance_km((place["lat"],place["lon"]),(p["lat"],p["lon"])) for p in existing)
                return place["score"]-.32*max(0,1-nearest/.35)
            i=max(range(len(pool)),key=lambda n:spread(pool[n]))
            p=pool.pop(i); existing.append(p); selected.append(p)
            if len(selected)>=24:return selected
        if not remaining:break
    return selected

def catalog_info(path:Path):
    if not path.is_file(): return None
    with connect(path) as conn:
        info={r["key"]:r["value"] for r in conn.execute("SELECT key,value FROM metadata")}
        count=int(info.pop("places")) if "places" in info else int(conn.execute("SELECT COUNT(*) FROM place").fetchone()[0])
        return {"places":count,**info}
