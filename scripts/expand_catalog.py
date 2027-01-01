#!/usr/bin/env python3
"""Import operator-provided regional OSM PBFs and record the derived data provenance."""
from __future__ import annotations
import argparse, gzip, hashlib, json, subprocess, sys, tempfile
from pathlib import Path
from zoneinfo import ZoneInfo
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('config',type=Path,help='JSON array of city metadata and local PBF filenames')
    p.add_argument('--input',type=Path,required=True,help='Directory containing the OSM PBFs')
    p.add_argument('--only',nargs='+',help='Only build selected city IDs')
    args=p.parse_args()
    root=Path(__file__).resolve().parents[1]
    manifest=root/'pages-cities.json'
    cfg=json.loads(args.config.read_text())
    catalog=json.loads(manifest.read_text())
    for row in cfg:
        if args.only and row['id'] not in args.only: continue
        row=dict(row)
        city=row['id']
        if not all(c.isascii() and (c.isalnum() or c=='-') for c in city) or not city:raise ValueError('Invalid city ID')
        source_city=row.pop('source_city')
        if not source_city.isalnum(): raise ValueError('Invalid source city name')
        source_url=row.pop('source',f'https://download.bbbike.org/osm/bbbike/{source_city}/')
        if not source_url.startswith('https://'):raise ValueError('Use HTTPS source attribution')
        west,south,east,north=row['bounds']
        lat,lon=row['center']
        if not (-180<=west<lon<east<=180 and -85<=south<lat<north<=85):raise ValueError('Invalid city bounds/centre')
        ZoneInfo(row['timezone'])
        with tempfile.TemporaryDirectory(dir=root/'data') as tmp:
            subprocess.run([sys.executable,str(root/'scripts/build_city_pack.py'),str(args.input/(source_city+'.pbf')),'--out',tmp,'--id',city,'--name',row['name'],'--name-ru',row['name_ru'],'--bbox='+','.join(map(str,row['bounds'])),'--source',source_url],check=True)
            data=(Path(tmp)/'city.json.gz').read_bytes()
            payload=json.loads(gzip.decompress(data))
            nodes=len(payload['nodes'])//2
            if len(data)>18_000_000 or nodes>800_000 or len(payload['edges'])>6_400_000:raise ValueError('Pack exceeds browser graph budget')
            row.update(source=source_url,built_at=payload['built_at'],license='ODbL-1.0',size=len(data),sha256=hashlib.sha256(data).hexdigest(),places=len(payload['places']),nodes=nodes)
            (root/'data-packs'/f'{city}.json.gz').write_bytes(data)
            catalog['cities']=[c for c in catalog['cities'] if c['id']!=city]+[row]
            manifest.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
            print('Built',city,row['size'],row['nodes'],row['places'],flush=True)
if __name__=='__main__':main()
