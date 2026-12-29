"""Conservative subset of OSM opening_hours. Unsupported rules are unknown."""
from datetime import datetime, timedelta
import re
DAYS=("Mo","Tu","We","Th","Fr","Sa","Su")
RULE=re.compile(r"(?:(\w{2}(?:-\w{2})?(?:,\w{2}(?:-\w{2})?)*)\s+)?(\d{2}:\d{2}-\d{2}:\d{2}(?:,\d{2}:\d{2}-\d{2}:\d{2})*)$")

def opening_status(hours:str|None, arrival:datetime, stay:int)->str:
    if not hours: return "unknown"
    if hours.strip()=="24/7": return "open"
    intervals=[]
    for raw in hours.split(";"):
        m=RULE.fullmatch(raw.strip())
        if not m: return "unknown"
        days,times=m.groups()
        ds=set(range(7))
        if days:
            ds=set()
            for group in days.split(","):
                pair=group.split("-")
                if any(d not in DAYS for d in pair): return "unknown"
                i,j=DAYS.index(pair[0]),DAYS.index(pair[-1])
                ds.update((i+k)%7 for k in range((j-i)%7+1))
        for time in times.split(","):
            try:
                begin,end=[[int(x) for x in t.split(":")] for t in time.split("-")]
                if any(not (0<=h<=24 and 0<=mi<60 and (h!=24 or mi==0)) for h,mi in (begin,end)):
                    return "unknown"
                a=begin[0]*60+begin[1]; b=end[0]*60+end[1]
                if a==b: return "unknown"
                if b<a: b+=1440
                intervals.append((ds,a,b))
            except ValueError: return "unknown"
    midnight=arrival.replace(hour=0,minute=0,second=0,microsecond=0)
    departure=arrival+timedelta(minutes=stay)
    for base in (midnight-timedelta(days=1),midnight):
        for days,a,b in intervals:
            if base.weekday() in days and base+timedelta(minutes=a)<=arrival and departure<=base+timedelta(minutes=b):
                return "open"
    return "closed"
