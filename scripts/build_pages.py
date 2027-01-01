#!/usr/bin/env python3
"""Stage small, pre-built city packs and local map archives for GitHub Pages."""
import argparse,base64,gzip,hashlib,json,shutil,subprocess
from pathlib import Path

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pmtiles",type=Path,required=True)
    parser.add_argument("--assets",type=Path,default=Path("data/map-assets"))
    parser.add_argument("--map-cache",type=Path,default=Path("data/pages-cache"))
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    manifest=json.loads((root/"pages-cities.json").read_text())
    out=root/"dist"/"packs"
    out.mkdir(parents=True,exist_ok=True)
    args.map_cache.mkdir(parents=True,exist_ok=True)
    for c in manifest["cities"]:
        id=c["id"]
        assert id.isascii() and all(x.isalnum() or x=="-" for x in id)
        origin=root/"data-packs"/(id+".json.gz")
        data=origin.read_bytes()
        if hashlib.sha256(data).hexdigest()!=c["sha256"]:raise RuntimeError("Graph checksum mismatch: "+id)
        obj=json.loads(gzip.decompress(data))
        if obj["id"]!=id or obj["bounds"]!=c["bounds"] or len(obj["places"])!=c["places"]:raise RuntimeError("Graph manifest mismatch: "+id)
        d=out/id;d.mkdir(exist_ok=True)
        shutil.copyfile(origin,d/"city.json.gz")
        bbox=",".join(str(x) for x in c["bounds"])
        cache=args.map_cache/(id+"-"+hashlib.sha256(bbox.encode()).hexdigest()[:12]+".pmtiles")
        if not cache.is_file():
            tmp=cache.with_suffix(".partial.pmtiles")
            bbox=",".join(str(x) for x in c["bounds"])
            subprocess.run([str(args.pmtiles.resolve()),"extract","https://latest.protomaps.com/v4.pmtiles",str(tmp),"--bbox="+bbox,"--maxzoom=15","--download-threads=2"],check=True)
            subprocess.run([str(args.pmtiles.resolve()),"verify",str(tmp)],check=True)
            tmp.rename(cache)
        subprocess.run([str(args.pmtiles.resolve()),"verify",str(cache)],check=True)
        if cache.stat().st_size>64_000_000:raise RuntimeError("City map exceeds browser fallback size")
        c["map_size"]=cache.stat().st_size
        c["map_sha256"]=hashlib.sha256(cache.read_bytes()).hexdigest()
        c["map_file"]="base-"+c["map_sha256"][:16]+".pmtiles"
        shutil.copyfile(cache,d/c["map_file"])
        print(f'{id}: graph {len(data)/1048576:.2f} MiB + map {cache.stat().st_size/1048576:.2f} MiB',flush=True)
    (out/"index.json").write_text(json.dumps(manifest,ensure_ascii=False,separators=(",",":")))
    shutil.copytree(args.assets,root/"dist"/"maps"/"assets",dirs_exist_ok=True)
    shutil.copyfile(root/"data-packs"/"LICENSE-DATA.md",out/"LICENSE-DATA.md")
    if not (root/"dist"/"maps"/"assets"/"sprites"/"v4"/"light.json").is_file():raise RuntimeError("Map sprite not installed")
    dist=root/"dist"
    assets=dist/"maps"/"assets"
    # Compress the map fonts/sprites into a single explicit offline download.
    entries=[[p.relative_to(dist).as_posix(),base64.b64encode(p.read_bytes()).decode()] for p in sorted(assets.rglob("*")) if p.is_file() and p.suffix in {".pbf",".json",".png"}]
    bundle=gzip.compress(json.dumps(entries,separators=(",",":")).encode(),compresslevel=9,mtime=0)
    (assets/"offline.json.gz").write_bytes(bundle)
    shell=sorted(p.relative_to(dist).as_posix() for p in dist.rglob("*") if p.is_file() and (p.relative_to(dist).parts[0] in {"assets","icons"} or p.name in {"index.html","favicon.svg","manifest.webmanifest"}))
    sw=dist/"sw.js"
    digest=hashlib.sha256()
    for p in shell:digest.update(p.encode());digest.update((dist/p).read_bytes())
    digest.update(sw.read_bytes());digest.update(bundle)
    version=digest.hexdigest()[:20]
    (dist/"offline-manifest.json").write_text(json.dumps({"version":version,"shell":shell,"asset_size":len(bundle),"asset_sha256":hashlib.sha256(bundle).hexdigest()},separators=(",",":")))
    sw.write_text(sw.read_text().replace("__BUILD_VERSION__",version))
    (dist/".nojekyll").touch()
    total=sum(p.stat().st_size for p in (root/"dist").rglob("*") if p.is_file())
    if total>500_000_000:raise RuntimeError("Pages artifact exceeds compact edition budget")
    print(f"Pages deployed bytes: {total:,}")
if __name__=="__main__":main()
