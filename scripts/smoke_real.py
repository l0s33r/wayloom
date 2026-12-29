#!/usr/bin/env python3
"""Verify a real imported dataset and pedestrian graph end-to-end in-process."""
import argparse
from datetime import datetime
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from app.main import app
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--city",required=True)
    args=p.parse_args()
    with TestClient(app) as c:
        config=c.get('/api/config').json()
        assert config['catalog'] and config['catalog']['places']>0,config
        r=c.get('/api/search',params={'q':args.city})
        r.raise_for_status()
        places=r.json()
        assert places,"No mapped starting point found"
        city=places[0]
        route=c.post('/api/plan',json={'lat':city['lat'],'lon':city['lon'],'minutes':240,
                   'start':datetime.now().replace(tzinfo=None,hour=10,minute=0,second=0,microsecond=0).isoformat(),
                   'categories':['sights','coffee','parks','culture','art'],'round_trip':True})
        route.raise_for_status()
        j=route.json()
        assert 0<j['total_minutes']<=240 and len(j['geometry'])>2 and j['stops']
        print('Coverage:',config['catalog']['coverage'])
        print('Places:',config['catalog']['places'])
        print('Start:',city['name'])
        print('Route:',j['distance_km'],'km;',j['total_minutes'],'minutes;',len(j['stops']),'stops;',len(j['geometry']),'route coordinates')
        for s in j['stops']: print(s['arrival'],s['name'])
if __name__=='__main__':main()
