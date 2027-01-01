#!/usr/bin/env python3
"""Import operator-provided regional OSM PBFs and record the derived data provenance."""
from __future__ import annotations
import argparse, gzip, hashlib, json, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zoneinfo import ZoneInfo
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('config',type=Path,help='JSON array of city metadata and local PBF filenames')
    p.add_argument('--input',type=Path,required=True,help='Directory containing the OSM PBFs')
    p.add_argument('--only',nargs='+',help='Only build selected city IDs')
    p.add_argument('--jobs',type=int,default=1,choices=range(1,4),help='Bounded parallel city builds')
    args=p.parse_args()
    root=Path(__file__).resolve().parents[1]
    manifest=root/'pages-cities.json'
    cfg=json.loads(args.config.read_text())
    catalog=json.loads(manifest.read_text())
    def build(row):
        row=dict(row)
        city=row['id']
        if not all(c.isascii() and (c.isalnum() or c=='-') for c in city) or not city:raise ValueError('Invalid city ID')
        source_city=row.pop('source_city',None)
        if source_city is not None and not source_city.isalnum():raise ValueError('Invalid source city name')
        filename=row.pop('pbf',source_city+'.pbf' if source_city else None)
        if not filename or Path(filename).name!=filename or not filename.endswith('.pbf'):raise ValueError('Use a PBF filename, not a path')
        source_url=row.pop('source',f'https://download.bbbike.org/osm/bbbike/{source_city}/' if source_city else '')
        if not source_url.startswith('https://'):raise ValueError('Use HTTPS source attribution')
        west,south,east,north=row['bounds']
        lat,lon=row['center']
        if not (-180<=west<lon<east<=180 and -85<=south<lat<north<=85):raise ValueError('Invalid city bounds/centre')
        ZoneInfo(row['timezone'])
        with tempfile.TemporaryDirectory(dir=root/'data') as tmp:
            subprocess.run([sys.executable,str(root/'scripts/build_city_pack.py'),str(args.input/filename),'--out',tmp,'--id',city,'--name',row['name'],'--name-ru',row['name_ru'],'--bbox='+','.join(map(str,row['bounds'])),'--source',source_url],check=True)
            data=(Path(tmp)/'city.json.gz').read_bytes()
            payload=json.loads(gzip.decompress(data))
            nodes=len(payload['nodes'])//2
            if len(data)>18_000_000 or nodes>800_000 or len(payload['edges'])>6_400_000:raise ValueError('Pack exceeds browser graph budget')
            row.update(source=source_url,built_at=payload['built_at'],license='ODbL-1.0',size=len(data),sha256=hashlib.sha256(data).hexdigest(),places=len(payload['places']),nodes=nodes)
            return row,data
    rows=[r for r in cfg if not args.only or r['id'] in args.only]
    with ThreadPoolExecutor(max_workers=args.jobs) as ex:
        for row,data in ex.map(build,rows):
            city=row['id']
            (root/'data-packs'/f'{city}.json.gz').write_bytes(data)
            catalog['cities']=[c for c in catalog['cities'] if c['id']!=city]+[row]
            manifest.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
            print('Built',city,row['size'],row['nodes'],row['places'],flush=True)
if __name__=='__main__':main()
