import math
import sqlite3
import tempfile
from pathlib import Path
from datetime import datetime
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.catalog import init_catalog,add_place,search_places,candidates,distance_km,catalog_info
from app.hours import opening_status
from app.planner import choose,choose_paths,distinct,create_itinerary
from app.router import decode_polyline,RoutingError,Valhalla
from app.main import app

MON=datetime(2026,12,28,10,0)
def poi(id,lat,lon,cat='sights',name='Place',hours='24/7',fee='no'):
    return {'osm_id':id,'name':name,'lat':lat,'lon':lon,'category':cat,'hours':hours,'fee':fee,'wheelchair':'yes','score':1.4,'prominence':2}

class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.path=Path(self.temp.name)/'places.sqlite'
        db=sqlite3.connect(self.path);init_catalog(db)
        for p in (poi('n1',45.01,12.01,name='Múseum'),poi('n2',45.004,12.0,'coffee','Coffee','Mo-Fr 09:00-17:00','yes'),
            poi('n3',45.002,12.02,'parks','Park'),poi('n4',-2,179.999,'parks','East'),poi('n5',-2,-179.999,'parks','West')):
            add_place(db,p)
        db.execute("INSERT INTO metadata VALUES ('coverage','Unit test')");db.commit();db.close()
    def tearDown(self):self.temp.cleanup()
    def test_search_diacritics_and_literal(self):
        self.assertEqual(search_places(self.path,'muse')[0]['osm_id'],'n1')
        self.assertEqual(search_places(self.path,'" OR *'),[])
    def test_category_filters_and_exclude(self):
        out=candidates(self.path,45,12,3,['sights','coffee','parks'],True,{'n3'},False,'en')
        self.assertEqual([x['osm_id'] for x in out],['n1'])
    def test_dateline(self):
        out=candidates(self.path,-2,179.9995,1,['parks'],False,set(),False,'en')
        self.assertEqual({x['osm_id'] for x in out},{'n4','n5'})
    def test_candidate_pool_is_balanced_and_bounded(self):
        with sqlite3.connect(self.path) as db:
            for i in range(30):
                for category in ('sights','coffee','parks'):
                    add_place(db,poi('x'+category+str(i),45.001+i*.0003,12.001,
                                     category,category+str(i)))
            db.commit()
        pool=candidates(self.path,45,12,3,['sights','coffee','parks'],False,set(),False,'en')
        self.assertEqual(len(pool),24)
        self.assertEqual({cat:sum(p['category']==cat for p in pool) for cat in ('sights','coffee','parks')},
                         {'sights':8,'coffee':8,'parks':8})
    def test_info(self):
        self.assertEqual(catalog_info(self.path)['places'],5)
    def test_api_validation_and_real_catalog(self):
        with patch('app.main.CATALOG',self.path):
            with TestClient(app) as c:
                self.assertEqual(c.get('/api/search',params={'q':'museum'}).status_code,200)
                self.assertEqual(c.post('/api/plan',json={'lat':999}).status_code,422)
                self.assertEqual(c.post('/api/plan',content='a').status_code,415)
                self.assertEqual(c.post('/api/plan',json={'x':'z'*17000}).status_code,413)
                self.assertEqual(c.get('/api/config').json()['catalog']['coverage'],'Unit test')
                self.assertIn("frame-ancestors 'none'",c.get('/api/health').headers['content-security-policy'])
    def test_missing_data(self):
        with patch('app.main.CATALOG',self.path.with_name('missing.sqlite')):
            with TestClient(app) as c:self.assertEqual(c.get('/api/search?q=museum').status_code,503)

class RouteTests(unittest.TestCase):
    def test_hours(self):
        self.assertEqual(opening_status('24/7',MON,30),'open')
        self.assertEqual(opening_status('Mo-Fr 09:00-11:00',MON,40),'open')
        self.assertEqual(opening_status('Mo-Fr 09:00-11:00',MON,70),'closed')
        self.assertEqual(opening_status('Su 22:00-11:00',MON,40),'open')
        self.assertEqual(opening_status('PH off; Mo-Fr 09:00-17:00',MON,40),'unknown')
        self.assertEqual(opening_status(None,MON,40),'unknown')
    def test_polyline(self):
        self.assertEqual(decode_polyline('??'),[[0,0]])
        with self.assertRaises(RoutingError):decode_polyline('~')
    def test_matrix_unreachable_and_closed(self):
        pts=[{'lat':45,'lon':12},poi('n1',45.001,12.001),poi('n2',45.002,12.002,hours='Tu 09:00-17:00'),
             poi('n3',45.003,12.003,'coffee')]
        m=[[0,60,60,math.inf],[60,0,60,math.inf],[60,60,0,60],[math.inf,math.inf,60,0]]
        self.assertEqual(choose(pts,m,MON,60,True,7),(1,))
    def test_time_budget_and_return(self):
        points=[{'lat':45,'lon':12},poi('n1',45.001,12.001),poi('n2',45.002,12.002,'coffee')]
        m=[[0,600,600],[600,0,600],[600,600,0]]
        self.assertEqual(choose(points,m,MON,25,True,6),())
        self.assertTrue(choose(points,m,MON,60,True,6))
    def test_route_budget_revalidated(self):
        pts=[{'lat':45,'lon':12},poi('n1',45.001,12.001),poi('n2',45.002,12.002,'coffee')]
        class MockRouter:
            def matrix(self,p,*args):return [[0 if a==b else 60 for b in range(len(p))] for a in range(len(p))]
            def route(self,p,*args):return [{'seconds':1200,'km':1,'geometry':[[p[i]['lon'],p[i]['lat']],[p[i+1]['lon'],p[i+1]['lat']]]} for i in range(len(p)-1)]
        plan=create_itinerary(pts,MockRouter(),MON,60,False,7,4.6,False,'en')
        self.assertIsNotNone(plan)
        self.assertEqual(len(plan['stops']),1)
        self.assertLessEqual(plan['total_minutes'],60)
        self.assertGreater(distance_km((45,12),(45.001,12)),0)

    def test_valhalla_matrix_batches_default_pair_limit(self):
        class MockValhalla(Valhalla):
            def __init__(self):self.calls=[]
            def call(self,path,payload):
                src=payload['sources']; dst=payload['targets']
                self.calls.append(len(src)*len(dst))
                return {'sources_to_targets':[[{'time':None if s['lat']==0 and t['lat']==24 else s['lat']*100+t['lat']}
                                              for t in dst] for s in src]}
        engine=MockValhalla()
        matrix=engine.matrix([{'lat':i,'lon':0} for i in range(25)],4.6,True)
        self.assertEqual(engine.calls,[225,225,175])
        self.assertEqual(len(matrix),25)
        self.assertEqual(matrix[24][24],2424)
        self.assertEqual(matrix[9][8],908)
        self.assertEqual(matrix[0][24],math.inf)
    def test_distinct_alternatives_budget_hours_and_legs(self):
        points=[{'lat':45,'lon':12}]+[poi('n'+str(i),45+i*.001,12.001,name='Stop '+str(i),
                                            hours='Tu 09:00-17:00' if i==1 else '24/7') for i in range(1,14)]
        class MockRouter:
            calls=0
            def matrix(self,p,*args):
                return [[0 if a==b else 60 for b in range(len(p))] for a in range(len(p))]
            def route(self,p,*args):
                self.calls+=1
                return [{'seconds':150,'km':.2,'geometry':[[p[i]['lon'],p[i]['lat']],[p[i+1]['lon'],p[i+1]['lat']]]}
                        for i in range(len(p)-1)]
        router=MockRouter()
        plan=create_itinerary(points,router,MON,100,True,4,4.6,False,'en')
        self.assertEqual(len(plan['alternatives']),3)
        previous=[]
        for route in [plan,*plan['alternatives']]:
            ids=tuple(s['id'] for s in route['stops'])
            self.assertTrue(distinct(ids,previous))
            previous.append(ids)
            self.assertNotIn('n1',ids)
            self.assertLessEqual(route['total_minutes'],100)
            self.assertEqual(route['geometry'][0],route['geometry'][-1])
            self.assertGreater(len(route['geometry']),2)
            self.assertTrue(all(s['hours_status']=='open' for s in route['stops']))
        self.assertLessEqual(router.calls,12)
        self.assertTrue(all('alternatives' not in r for r in plan['alternatives']))
    def test_reordered_subset_and_near_duplicate_are_rejected(self):
        self.assertFalse(distinct((2,1),[(1,2)]))
        self.assertFalse(distinct((1,),[(1,2)]))
        self.assertFalse(distinct((1,2,3,5),[(1,2,3,4)]))
        self.assertTrue(distinct((2,3),[(1,2)]))
        pts=[{'lat':45,'lon':12},poi('n1',45.001,12.001),poi('n2',45.002,12.002)]
        m=[[0 if i==j else 60 for j in range(3)] for i in range(3)]
        best=choose_paths(pts,m,MON,100,True,9,limit=1)[0]
        self.assertEqual(set(best),{1,2})
        self.assertEqual(choose_paths(pts,m,MON,100,True,9,[best]),[])
    def test_alternative_router_failure_preserves_primary(self):
        pts=[{'lat':45,'lon':12},poi('n1',45.001,12.001),poi('n2',45.002,12.002)]
        class MockRouter:
            calls=0
            def matrix(self,p,*args): return [[0 if i==j else 60 for j in range(len(p))] for i in range(len(p))]
            def route(self,p,*args):
                self.calls+=1
                if self.calls>1:raise RoutingError('optional route unavailable')
                return [{'seconds':60,'km':.1,'geometry':[[p[0]['lon'],p[0]['lat']],[p[1]['lon'],p[1]['lat']]]}]
        result=create_itinerary(pts,MockRouter(),MON,30,False,1,4.6,False,'en')
        self.assertEqual(len(result['stops']),1)
        self.assertEqual(result['alternatives'],[])
if __name__=='__main__':unittest.main()
