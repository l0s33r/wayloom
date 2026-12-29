"""Wayloom HTTP interface. No accounts, trackers, public map APIs or user data storage."""
from __future__ import annotations
from datetime import datetime
import os
from pathlib import Path
import math
import sqlite3
import threading
import time
from collections import defaultdict, deque
from typing import Literal
from fastapi import FastAPI, Query, Request, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .catalog import CATEGORIES, catalog_info, search_places, candidates
from .planner import create_itinerary
from .router import Valhalla, LocalValhalla, RoutingError

ROOT=Path(__file__).resolve().parents[1]
DATA=Path(os.environ.get("WAYLOOM_DATA",ROOT/"data"))
CATALOG=DATA/"catalog.sqlite"
BASEMAP=DATA/"base.pmtiles"
ASSETS=DATA/"map-assets"
DIST=ROOT/"dist"
router=Valhalla(os.environ["VALHALLA_URL"]) if os.environ.get("VALHALLA_URL") else LocalValhalla(DATA/"valhalla.json")
app=FastAPI(title="Wayloom", docs_url=None,redoc_url=None,openapi_url=None)
lock=threading.Lock(); requests=defaultdict(deque)
slots=threading.BoundedSemaphore(int(os.environ.get("PLAN_CONCURRENCY","3")))

@app.middleware("http")
async def protection(request:Request, call_next):
    path=request.url.path
    if path.startswith("/api/"):
        now=time.monotonic()
        # Never trust unauthenticated forwarded headers. A proxy may perform its own IP limits.
        key=(request.client.host if request.client else "unknown", "plan" if path=="/api/plan" else "read")
        cap=12 if key[1]=="plan" else 100
        with lock:
            if len(requests)>5000:
                for k,v in list(requests.items()):
                    if not v or v[-1]<now-60: del requests[k]
            if len(requests)>6000 and key not in requests:
                return JSONResponse({"detail":"Service busy"},status_code=503)
            q=requests[key]
            while q and q[0]<now-60:q.popleft()
            if len(q)>=cap:return JSONResponse({"detail":"Too many requests, try again shortly"},status_code=429,headers={"Retry-After":"60"})
            q.append(now)
        if request.method=="POST":
            if request.headers.get("content-type","").split(";")[0]!="application/json":
                return JSONResponse({"detail":"JSON required"},status_code=415)
            try: length=int(request.headers.get("content-length","-1"))
            except ValueError: length=-1
            if length<0 or length>16384:
                return JSONResponse({"detail":"Request exceeds limit"},status_code=413)
            if len(await request.body())>16384:
                return JSONResponse({"detail":"Request exceeds limit"},status_code=413)
    response=await call_next(request)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="no-referrer"
    response.headers["X-Frame-Options"]="DENY"
    response.headers["Permissions-Policy"]="camera=(), microphone=(), geolocation=(self)"
    response.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    if path.startswith("/api/"):response.headers["Cache-Control"]="no-store"
    return response

class PlanRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    lat:float=Field(ge=-85,le=85,allow_inf_nan=False)
    lon:float=Field(ge=-180,le=180,allow_inf_nan=False)
    minutes:int=Field(ge=30,le=480)
    start:datetime
    categories:list[Literal["culture","sights","parks","views","coffee","food","shops","art"]]=Field(min_length=1,max_length=8)
    round_trip:bool=False
    free_only:bool=False
    accessible:bool=False
    pace:Literal["relaxed","normal","brisk"]="normal"
    max_stops:int=Field(default=7,ge=1,le=9)
    excluded:list[str]=Field(default_factory=list,max_length=30)
    lang:Literal["en","ru"]="en"

    @field_validator("start")
    @classmethod
    def local_clock(cls,value):
        if value.tzinfo is not None: raise ValueError("Use the destination's local wall-clock time without a timezone offset")
        if not 2000<=value.year<=2100:raise ValueError("Invalid date")
        return value

    @field_validator("excluded")
    @classmethod
    def ids(cls,value):
        if any(len(x)>35 or not x.isascii() for x in value):raise ValueError("Invalid exclusion identifiers")
        return value

@app.get("/api/health")
def health():
    return {"ok":True}

@app.get("/api/config")
def config():
    try:info=catalog_info(CATALOG)
    except Exception:info=None
    return {"catalog":info,"map_ready":BASEMAP.is_file() and (ASSETS/"fonts").is_dir() and (ASSETS/"sprites/v4/light.json").is_file(),
            "categories":[{"id":k,"minutes":v} for k,v in CATEGORIES.items()],
            "attribution":"© OpenStreetMap contributors","routing":"Valhalla","version":"0.1.0"}

@app.get("/api/search")
def search(q:str=Query(min_length=2,max_length=100),lat:float|None=Query(None,ge=-85,le=85),lon:float|None=Query(None,ge=-180,le=180),lang:Literal["en","ru"]="en"):
    if not CATALOG.is_file():raise HTTPException(503,"Place catalog not installed")
    try: rows=search_places(CATALOG,q,lat,lon)
    except sqlite3.Error:raise HTTPException(503,"Place catalog temporarily unavailable")
    return [{"id":x["osm_id"],"name":x.get("name_"+lang) or x["name"],"original_name":x["name"],
            "category":x["category"],"lat":x["lat"],"lon":x["lon"],"detail":x.get("detail")} for x in rows]

@app.post("/api/plan")
def plan(req:PlanRequest):
    if not CATALOG.is_file(): raise HTTPException(503,"Place catalog not installed")
    if not slots.acquire(blocking=False): raise HTTPException(503,"Routing capacity busy, try again shortly")
    try:
        # Keep candidate search local and realistic; matrix validates walking times.
        speed={"relaxed":3.4,"normal":4.6,"brisk":5.5}[req.pace]
        if req.accessible: speed=min(speed,3.8)
        radius=max(.6,min(12,speed*req.minutes/60*(.52 if req.round_trip else .72)))
        pool=candidates(CATALOG,req.lat,req.lon,radius,list(dict.fromkeys(req.categories)),req.free_only,set(req.excluded),req.accessible,req.lang)
        if not pool:raise HTTPException(404,"No matching mapped public places near this point")
        points=[{"lat":req.lat,"lon":req.lon}]+pool
        result=create_itinerary(points,router,req.start,req.minutes,req.round_trip,req.max_stops,speed,req.accessible,req.lang)
        if result is None:raise HTTPException(422,"No walk fits these constraints; extend time or change interests")
        return result
    except sqlite3.Error:
        raise HTTPException(503,"Place catalog temporarily unavailable")
    except RoutingError:
        raise HTTPException(503,"Walking route unavailable in this area. Check coverage or try another starting point.")
    finally:slots.release()

@app.get("/maps/base.pmtiles")
def base():
    if not BASEMAP.is_file(): raise HTTPException(404,"Basemap not installed")
    return FileResponse(BASEMAP,media_type="application/octet-stream",headers={"Cache-Control":"public,max-age=3600"})

if ASSETS.is_dir():
    app.mount("/maps/assets",StaticFiles(directory=ASSETS),name="maps-assets")
if (DIST/"assets").is_dir():
    app.mount("/assets",StaticFiles(directory=DIST/"assets"),name="web-assets")

@app.get("/")
def index():
    if not (DIST/"index.html").is_file():raise HTTPException(503,"Frontend must be built with npm run build")
    return FileResponse(DIST/"index.html",headers={"Cache-Control":"no-cache"})

@app.get("/favicon.svg")
def icon():return FileResponse(DIST/"favicon.svg",media_type="image/svg+xml")
@app.get("/robots.txt")
def robots():return FileResponse(DIST/"robots.txt",media_type="text/plain")
@app.get("/manifest.webmanifest")
def manifest():return FileResponse(DIST/"manifest.webmanifest",media_type="application/manifest+json")
