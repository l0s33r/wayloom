import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {Graph,createPlan,openingStatus,searchPlaces} from '../web/static-worker.js';
const manifest=JSON.parse(await fs.readFile(new URL('../pages-cities.json',import.meta.url)));
test('opening hours are conservative',()=>{
 const mon=Date.parse('2026-12-28T10:00Z');
 assert.equal(openingStatus('Mo-Fr 09:00-11:00',mon,40),'open');
 assert.equal(openingStatus('Mo-Fr 09:00-11:00',mon,70),'closed');
 assert.equal(openingStatus('PH off; Mo-Fr 09:00-17:00',mon,40),'unknown');
 assert.equal(openingStatus('Su 22:00-11:00',mon,40),'open');
});
for(const meta of manifest.cities)test(meta.id+' real city graph, timed loop and local search',async()=>{
 const city=JSON.parse(gunzipSync(await fs.readFile(new URL('../data-packs/'+meta.id+'.json.gz',import.meta.url))));
 assert.equal(city.id,meta.id);
 const graph=new Graph(city);
 assert.equal(graph.n,meta.nodes);
 const found=searchPlaces(city.places,meta.id==='saratov'?'Саратов':meta.id==='moscow'?'Москва':'Andorra','ru');
 assert.ok(found.length);
 const plan=createPlan(city,graph,{lat:meta.center[0],lon:meta.center[1],minutes:180,start:'2026-12-30T10:00',round_trip:true,pace:'normal',lang:'ru',categories:['sights','coffee','parks','culture'],max_stops:7});
 assert.ok(plan.stops.length>=2);
 assert.ok(plan.geometry.length>2);
 assert.ok(plan.total_minutes<=180);
 assert.ok(plan.distance_km>0);
 console.log(meta.id,plan.total_minutes,'minutes',plan.distance_km,'km',plan.stops.length,'stops');
 assert.throws(()=>createPlan(city,graph,{lat:-60,lon:150,minutes:180,start:'2026-12-30T10:00',categories:['sights']}),/outside/);
});
