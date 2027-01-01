#!/usr/bin/env python3
"""Create small country-level gazetteer shards from official GeoNames data (CC BY 4.0)."""
import argparse, gzip, json, re, zipfile
from collections import defaultdict
from pathlib import Path
from datetime import datetime, timezone

def write(path, obj):
    path.write_bytes(gzip.compress(json.dumps(obj, separators=(",",":"), ensure_ascii=False).encode(), mtime=0))

def build(cities_zip, country_info, output):
    output.mkdir(parents=True, exist_ok=True)
    countries={}
    for line in country_info.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"): continue
        f=line.split("\t")
        if len(f)>4 and re.fullmatch("[A-Z]{2}", f[0]):countries[f[0]]=f[4]
    groups=defaultdict(list)
    with zipfile.ZipFile(cities_zip) as z, z.open("cities500.txt") as rows:
        for b in rows:
            f=b.decode().rstrip("\r\n").split("\t")
            if len(f)!=19 or f[6]!="P" or not re.fullmatch("[A-Z]{2}",f[8]):continue
            try:
                ident=int(f[0]); lat=float(f[4]); lon=float(f[5]); pop=int(f[14] or 0)
            except ValueError:continue
            if not (-85<=lat<=85 and -180<=lon<=180 and ident>0):continue
            ru=next((a for a in f[3].split(",") if re.search("[А-Яа-яЁё]",a)),f[1])
            groups[f[8]].append([ident,f[1],f[2],ru,round(lat,5),round(lon,5),f[17],pop,f[10]])
    for cc, rows in sorted(groups.items()):
        rows.sort(key=lambda r:(-r[7],r[1],r[0]))
        write(output/(cc+".json.gz"),rows)
    index={"version":1,"source":"https://www.geonames.org/export/","license":"CC-BY-4.0",
           "generated_at":datetime.now(timezone.utc).isoformat(),
           "count":sum(map(len,groups.values())),
           "countries":[[cc,name,len(groups[cc])] for cc,name in sorted(countries.items(),key=lambda x:x[1])],
          }
    (output/"index.json").write_text(json.dumps(index,separators=(",",":"),ensure_ascii=False))
    print(f'{index["count"]:,} populated places, {len(index["countries"])} countries and territories, {sum(bool(v) for v in groups.values())} populated-data shards')
    return index

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("cities_zip",type=Path);p.add_argument("country_info",type=Path);p.add_argument("--out",type=Path,default=Path("web/public/world"))
    a=p.parse_args();build(a.cities_zip,a.country_info,a.out)
