"""Optional on-demand atlas server; serves browser routes without a planet install."""
from __future__ import annotations
from collections import deque
from pathlib import Path
from threading import Lock
import gzip,json,os,re,shutil,time
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, RedirectResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ConfigDict
from starlette.concurrency import run_in_threadpool
from scripts.build_world_pack import build,DEFAULT_GOB,DEFAULT_MAP

ROOT=Path(__file__).resolve().parents[1]
DIST=Path(os.environ.get("WAYLOOM_WORLD_DIST",ROOT/"dist"))
CACHE=Path(os.environ.get("WAYLOOM_WORLD_CACHE",ROOT/"data/world-cache"))
GOB=os.environ.get("WAYLOOM_WORLD_GOB",DEFAULT_GOB)
MAP=os.environ.get("WAYLOOM_WORLD_MAP",DEFAULT_MAP)
GOL=os.environ.get("WAYLOOM_GOL","gol")
PMTILES=os.environ.get("WAYLOOM_PMTILES","pmtiles")
PREFIX="/wayloom"
CACHE.mkdir(parents=True,exist_ok=True)
mutex=Lock(); builds=deque()
MAX_BYTES=1_500_000_000;MAX_PACKS=30;MAX_BUILDS=20
app=FastAPI(title="Wayloom world atlas",docs_url=None,redoc_url=None,openapi_url=None)

@app.middleware("http")
async def headers(request:Request,call_next):
    response=await call_next(request)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="no-referrer"
    response.headers["X-Frame-Options"]="DENY"
    response.headers["Permissions-Policy"]="camera=(), microphone=(), geolocation=(self)"
    response.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    return response

class CityRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    country:str=Field(pattern=r"^[A-Z]{2}$")
    id:int=Field(gt=0,le=100000000)

def city_from_catalog(cc,ident):
    path=DIST/"world"/(cc+".json.gz")
    if not path.is_file():raise HTTPException(404,"Unknown country")
    with gzip.open(path,"rt",encoding="utf-8") as f:rows=json.load(f)
    r=next((row for row in rows if row[0]==ident),None)
    if r is None:raise HTTPException(404,"Unknown city")
    index=json.loads((DIST/"world/index.json").read_text())
    country=next((c[1] for c in index["countries"] if c[0]==cc),cc)
    return {"id":f"g-{cc.lower()}-{ident}","name":r[1],"name_ru":r[3],
            "center":[r[4],r[5]],"timezone":r[6],"country":country,"country_ru":country}

def cached(path):
    try:
        meta=json.loads((path/"meta.json").read_text())
        if (path/"city.json.gz").is_file() and (path/meta["map_file"]).is_file():
            os.utime(path/"meta.json",None)
            return meta
    except (OSError,ValueError,KeyError):pass
    return None

def prune(protect):
    dirs=[p for p in CACHE.iterdir() if p.is_dir() and re.fullmatch(r"g-[a-z]{2}-\d+",p.name) and (p/"meta.json").is_file()]
    sizes={p:sum(f.stat().st_size for f in p.iterdir() if f.is_file()) for p in dirs}
    total=sum(sizes.values())
    for p in sorted(dirs,key=lambda p:(p/"meta.json").stat().st_mtime):
        if total<=MAX_BYTES and len(sizes)<=MAX_PACKS:break
        if p==protect:continue
        shutil.rmtree(p);total-=sizes.pop(p)

def prepare(req):
    city=city_from_catalog(req.country,req.id);target=CACHE/city["id"]
    existing=cached(target)
    if existing:return existing
    if not mutex.acquire(blocking=False):raise HTTPException(503,"Another city is being prepared",headers={"Retry-After":"30"})
    try:
        existing=cached(target)
        if existing:return existing
        now=time.monotonic()
        while builds and builds[0]<now-86400:builds.popleft()
        if len(builds)>=MAX_BUILDS:raise HTTPException(429,"Daily build limit reached",headers={"Retry-After":"3600"})
        builds.append(now)
        try:
            result=build(city,target,GOL,PMTILES,GOB,MAP)
        except Exception:
            shutil.rmtree(target,ignore_errors=True)
            raise HTTPException(503,"No verified walking pack could be prepared")
        prune(target)
        return result
    finally:mutex.release()

@app.get("/")
def home():return RedirectResponse(PREFIX+"/")
@app.get(PREFIX+"/world-config.json")
def world_config():return {"enabled":True}
@app.get(PREFIX+"/health")
def health():return {"ok":True,"mode":"world"}
@app.post(PREFIX+"/world/prepare")
async def prepare_city(request:Request):
    if request.headers.get("content-type","").split(";")[0]!="application/json":raise HTTPException(415,"JSON required")
    origin=request.headers.get("origin")
    if origin and origin.split("://",1)[-1]!=request.headers.get("host"):raise HTTPException(403,"Same origin required")
    if len(request.headers.get("content-length",""))>5:raise HTTPException(413,"Request too large")
    try:length=int(request.headers.get("content-length","-1"))
    except ValueError:length=-1
    if not 0<length<=512:raise HTTPException(413,"Request too large")
    body=await request.body()
    if len(body)>512:raise HTTPException(413,"Request too large")
    try:req=CityRequest.model_validate_json(body)
    except ValueError:raise HTTPException(422,"Invalid city")
    return await run_in_threadpool(prepare,req)

@app.api_route(PREFIX+"/packs/{ident}/{filename}",methods=["GET","HEAD"])
def dynamic_pack(ident:str,filename:str):
    if not re.fullmatch(r"[a-z0-9-]+",ident) or not re.fullmatch(r"city\.json\.gz|base(?:-[a-f0-9]{16})?\.pmtiles",filename):
        raise HTTPException(404)
    base=CACHE if re.fullmatch(r"g-[a-z]{2}-\d+",ident) else DIST/"packs"
    path=base/ident/filename
    if not path.is_file():raise HTTPException(404)
    return FileResponse(path,media_type="application/octet-stream")

app.mount(PREFIX,StaticFiles(directory=DIST,html=True,check_dir=False),name="atlas")
