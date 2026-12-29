"""Budgeted, diverse itineraries; no fabricated distances or opening hours."""
from datetime import timedelta
from dataclasses import dataclass
import math
from .catalog import CATEGORIES
from .hours import opening_status
from .router import RoutingError

@dataclass(frozen=True)
class State:
    path: tuple[int,...]
    elapsed: int
    score: float
    counts: tuple[str,...]

def visit_minutes(p):
    return CATEGORIES[p["category"]]

def choose(points,matrix,start_time,minutes,round_trip,max_stops):
    limit=minutes*60
    best=State((),0,0,())
    beam=[best]
    for _ in range(max_stops):
        next_states=[]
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
                if finish+back>limit: continue
                status=opening_status(p.get("hours"),start_time+timedelta(seconds=arrival),stay)
                if status=="closed": continue
                count=state.counts.count(p["category"])
                value=p.get("score",1.0)+(.7 if count==0 else -.35*count)+(.2 if status=="open" else -.12)
                candidate=State(state.path+(i,),finish,state.score+value,state.counts+(p["category"],))
                next_states.append(candidate)
                if (candidate.score,-candidate.elapsed,candidate.path)>(best.score,-best.elapsed,best.path):
                    best=candidate
        if not next_states: break
        # Keep distinct alternatives with bounded work.
        next_states.sort(key=lambda s:(-s.score,s.elapsed,s.path))
        beam=next_states[:90]
    return best.path

def create_itinerary(points,router,start_time,minutes,round_trip,max_stops,speed,accessible,lang):
    if len(points)<2: return None
    matrix=router.matrix(points,speed,accessible)
    path=choose(points,matrix,start_time,minutes,round_trip,max_stops)
    if not path: return None
    # Matrix distances are planning estimates; validate against the actual routed legs.
    # Reduce the itinerary rather than promise a schedule the detailed route can't fit.
    for _ in range(len(path)):
        indices=[0,*path,*([0] if round_trip else [])]
        legs=router.route([points[i] for i in indices],speed,accessible,lang)
        total=0; stops=[]; geometry=[]; invalid=False
        for j,leg in enumerate(legs):
            total+=math.ceil(leg["seconds"])
            coords=leg["geometry"]
            geometry.extend(coords[1:] if geometry and coords[0]==geometry[-1] else coords)
            idx=indices[j+1]
            if idx:
                place=points[idx]; stay=visit_minutes(place)
                arrival=start_time+timedelta(seconds=total)
                status=opening_status(place.get("hours"),arrival,stay)
                if status=="closed": invalid=True; break
                total+=stay*60
                stops.append({"id":place["osm_id"],"name":place["name"],"category":place["category"],
                              "lat":place["lat"],"lon":place["lon"],"arrival":arrival.isoformat(timespec="minutes"),
                              "stay":stay,"walk_minutes":math.ceil(leg["seconds"]/60),"distance_km":round(leg["km"],2),
                              "hours":place.get("hours"),"hours_status":status,"fee":place.get("fee") or "unknown",
                              "wheelchair":place.get("wheelchair") or "unknown","detail":place.get("detail")})
        if not invalid and total<=minutes*60:
            return {"stops":stops,"geometry":geometry,"distance_km":round(sum(l["km"] for l in legs),2),
                    "walk_minutes":math.ceil(sum(l["seconds"] for l in legs)/60),"total_minutes":math.ceil(total/60),
                    "end":(start_time+timedelta(seconds=total)).isoformat(timespec="minutes"),"round_trip":round_trip,
                    "return_minutes":math.ceil(legs[-1]["seconds"]/60) if round_trip else 0,"budget_minutes":minutes,
                    "start":{"lat":points[0]["lat"],"lon":points[0]["lon"]}}
        path=path[:-1]
    return None
