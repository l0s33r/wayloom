"""Valhalla calls are strictly to the operator-configured endpoint."""
from __future__ import annotations
import math
import httpx

class RoutingError(Exception): pass

def decode_polyline(encoded: str):
    """Valhalla polyline6 to GeoJSON longitude, latitude."""
    coords=[]; lat=lon=0; i=0
    if len(encoded)>2_000_000: raise RoutingError("Route geometry too large")
    def next_num():
        nonlocal i
        value=shift=0
        while i<len(encoded) and shift<=35:
            c=ord(encoded[i])-63; i+=1
            if not 0<=c<=63: raise RoutingError("Invalid route geometry")
            value|=(c&31)<<shift
            if c<32: return ~(value>>1) if value&1 else value>>1
            shift+=5
        raise RoutingError("Incomplete route geometry")
    while i<len(encoded):
        lat+=next_num(); lon+=next_num()
        point=[lon/1e6,lat/1e6]
        if not -180<=point[0]<=180 or not -90<=point[1]<=90: raise RoutingError("Invalid route point")
        coords.append(point)
    return coords

class Valhalla:
    def __init__(self,url):
        self.url=url.rstrip("/")
        self.client=httpx.Client(timeout=httpx.Timeout(18.0,connect=3.0),follow_redirects=False,trust_env=False)

    def call(self,path,payload):
        try:
            r=self.client.post(f"{self.url}/{path}",json=payload)
            if r.status_code != 200: raise RoutingError("No pedestrian routing result")
            return r.json()
        except (httpx.HTTPError,ValueError) as e:
            raise RoutingError("Routing engine temporarily unavailable") from e

    @staticmethod
    def locations(points):
        return [{"lat":float(p["lat"]),"lon":float(p["lon"])} for p in points]

    @staticmethod
    def options(speed,accessible=False):
        result={"pedestrian":{"walking_speed":speed}}
        if accessible: result["pedestrian"].update({"type":"wheelchair","step_penalty":600})
        return result

    def matrix(self,points,speed,accessible=False):
        locations=self.locations(points)
        n=len(points)
        # Valhalla's pedestrian matrix defaults to 225 location pairs.
        # Split sources into rows against the same ordered destination list;
        # no setup changes are needed for existing installations.
        if not 1<=n<=25:raise RoutingError("Invalid matrix size")
        rows_per_request=max(1,225//n)
        result=[]
        for offset in range(0,n,rows_per_request):
            sources=locations[offset:offset+rows_per_request]
            raw=self.call("sources_to_targets",{"sources":sources,"targets":locations,"costing":"pedestrian",
                                     "costing_options":self.options(speed,accessible),"units":"kilometers","verbose":True})
            data=raw.get("sources_to_targets")
            if not isinstance(data,list) or len(data)!=len(sources): raise RoutingError("Invalid route matrix")
            for row in data:
                if not isinstance(row,list) or len(row)!=n: raise RoutingError("Incomplete route matrix")
                rr=[]
                for entry in row:
                    t=entry.get("time")
                    rr.append(float(t) if isinstance(t,(int,float)) and math.isfinite(t) and t>=0 else math.inf)
                result.append(rr)
        return result

    def route(self,points,speed,accessible=False,lang="en"):
        raw=self.call("route",{"locations":self.locations(points),"costing":"pedestrian","costing_options":self.options(speed,accessible),
                        "units":"kilometers","language":"ru-RU" if lang=="ru" else "en-US","directions_type":"none"})
        try:
            trip=raw["trip"]; legs=trip["legs"]
            if len(legs)!=len(points)-1: raise RoutingError("Incomplete walking route")
            result=[]
            for leg in legs:
                coords=decode_polyline(leg["shape"])
                t=float(leg["summary"]["time"]); km=float(leg["summary"]["length"])
                if len(coords)<2 or not (math.isfinite(t) and math.isfinite(km) and t>=0 and km>=0): raise RoutingError("Invalid leg")
                result.append({"seconds":t,"km":km,"geometry":coords})
            return result
        except (KeyError,TypeError,ValueError) as e: raise RoutingError("Invalid route response") from e

class LocalValhalla(Valhalla):
    """Single-process actor: no routing socket and no remote dependencies."""
    def __init__(self,config):
        import threading
        self.config=str(config)
        self.actor=None
        self.lock=threading.Lock()

    def call(self,path,payload):
        try:
            import valhalla
            with self.lock:
                if self.actor is None:self.actor=valhalla.Actor(self.config)
                func=self.actor.matrix if path=="sources_to_targets" else self.actor.route
                return func(payload)
        except (RuntimeError,ValueError,TypeError,ImportError,OSError) as exc:
            raise RoutingError("Local routing graph unavailable") from exc
