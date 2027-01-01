"""Budgeted, diverse itineraries; no fabricated distances or opening hours."""
from datetime import timedelta
from dataclasses import dataclass
from collections import Counter
import math
from .catalog import CATEGORIES
from .hours import opening_status
from .router import RoutingError

MAX_ALTERNATIVES = 3
BEAM_WIDTH = 72

@dataclass(frozen=True)
class State:
    path: tuple[int,...]
    elapsed: int
    score: float
    priority: float
    counts: tuple[str,...]

def visit_minutes(p):
    return CATEGORIES[p["category"]]

def distinct(path, previous):
    """No reordered duplicates, subsets or almost-identical alternatives."""
    ids = set(path)
    for other in previous:
        shared = len(ids.intersection(other))
        difference = max(1, math.ceil(min(len(path),len(other)) * .3))
        if len(path)-shared < difference or len(other)-shared < difference:
            return False
    return True

def rank(state):
    return (-state.priority,-state.score,state.elapsed,state.path)

def choose_paths(points,matrix,start_time,minutes,round_trip,max_stops,previous=(),limit=8):
    """Bounded beam search with a soft penalty for reused points.

    Matrix times and opening hours prune each path. Keep separate last nodes
    for a given stop set (paths can be directed or have different time windows).
    """
    budget=minutes*60
    beam=[State((),0,0,0,())]
    used=Counter(i for path in previous for i in path)
    eligible={}
    for _ in range(max_stops):
        next_states={}
        for state in beam:
            prev=state.path[-1] if state.path else 0
            for i,p in enumerate(points[1:],1):
                if i in state.path: continue
                travel=matrix[prev][i]
                back=matrix[i][0] if round_trip else 0
                if not math.isfinite(travel+back): continue
                arrival=state.elapsed+math.ceil(travel)
                stay=visit_minutes(p)
                finish=arrival+stay*60
                if finish+math.ceil(back)>budget: continue
                status=opening_status(p.get("hours"),start_time+timedelta(seconds=arrival),stay)
                if status=="closed": continue
                count=state.counts.count(p["category"])
                value=p.get("score",1.0)+(.7 if count==0 else -.35*count)+(.2 if status=="open" else -.12)
                candidate=State(state.path+(i,),finish,state.score+value,
                                state.priority+value-.85*used[i],state.counts+(p["category"],))
                signature=frozenset(candidate.path)
                key=(signature,i)
                old=next_states.get(key)
                if old is None or rank(candidate)<rank(old):next_states[key]=candidate
                if distinct(candidate.path,previous):
                    old=eligible.get(signature)
                    if old is None or rank(candidate)<rank(old):eligible[signature]=candidate
        if not next_states: break
        beam=sorted(next_states.values(),key=rank)[:BEAM_WIDTH]
    return [state.path for state in sorted(eligible.values(),key=rank)[:limit]]

def choose(points,matrix,start_time,minutes,round_trip,max_stops):
    paths=choose_paths(points,matrix,start_time,minutes,round_trip,max_stops,limit=1)
    return paths[0] if paths else ()

def render_itinerary(points,router,path,start_time,minutes,round_trip,speed,accessible,lang):
    """Validate actual geometry, time budget and opening hours for this exact order."""
    indices=[0,*path,*([0] if round_trip else [])]
    legs=router.route([points[i] for i in indices],speed,accessible,lang)
    if len(legs)!=len(indices)-1:return None
    total=0; stops=[]; geometry=[]
    for j,leg in enumerate(legs):
        total+=math.ceil(leg["seconds"])
        coords=leg["geometry"]
        geometry.extend(coords[1:] if geometry and coords[0]==geometry[-1] else coords)
        idx=indices[j+1]
        if idx:
            place=points[idx]; stay=visit_minutes(place)
            arrival=start_time+timedelta(seconds=total)
            status=opening_status(place.get("hours"),arrival,stay)
            if status=="closed":return None
            total+=stay*60
            stops.append({"id":place["osm_id"],"name":place["name"],"category":place["category"],
                          "lat":place["lat"],"lon":place["lon"],"arrival":arrival.isoformat(timespec="minutes"),
                          "stay":stay,"walk_minutes":math.ceil(leg["seconds"]/60),"distance_km":round(leg["km"],2),
                          "hours":place.get("hours"),"hours_status":status,"fee":place.get("fee") or "unknown",
                          "wheelchair":place.get("wheelchair") or "unknown","detail":place.get("detail")})
    if total>minutes*60 or len(geometry)<2 or not stops:return None
    return {"stops":stops,"geometry":geometry,"distance_km":round(sum(l["km"] for l in legs),2),
            "walk_minutes":math.ceil(sum(l["seconds"] for l in legs)/60),"total_minutes":math.ceil(total/60),
            "end":(start_time+timedelta(seconds=total)).isoformat(timespec="minutes"),"round_trip":round_trip,
            "return_minutes":math.ceil(legs[-1]["seconds"]/60) if round_trip else 0,"budget_minutes":minutes,
            "start":{"lat":points[0]["lat"],"lon":points[0]["lon"]}}

def create_itinerary(points,router,start_time,minutes,round_trip,max_stops,speed,accessible,lang):
    if len(points)<2:return None
    matrix=router.matrix(points,speed,accessible)
    routes=[]; accepted=[]; evaluated={}
    # The matrix estimates leg times; exact routing may be slower. Try valid
    # shorter prefixes rather than promising a route that cannot be completed.
    # A failed optional route does not discard an already verified primary.
    attempts=0
    while len(routes)<=MAX_ALTERNATIVES and attempts<12:
        found=False
        for candidate in choose_paths(points,matrix,start_time,minutes,round_trip,max_stops,accepted):
            path=candidate
            while path and distinct(path,accepted) and attempts<12:
                if path not in evaluated:
                    attempts+=1
                    try:
                        evaluated[path]=render_itinerary(points,router,path,start_time,minutes,round_trip,speed,accessible,lang)
                    except RoutingError:
                        if not routes:raise
                        result=dict(routes[0])
                        result["alternatives"]=routes[1:]
                        return result
                route=evaluated[path]
                if route is not None:
                    accepted.append(path); routes.append(route); found=True; break
                path=path[:-1]
            if found or attempts>=12:break
        if not found:break
    if not routes:return None
    return {**routes[0],"alternatives":routes[1:]}
