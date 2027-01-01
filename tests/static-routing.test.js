import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {Graph,createPlan,openingStatus,searchPlaces,choosePaths} from '../web/static-worker.js';
const manifest=JSON.parse(await fs.readFile(new URL('../pages-cities.json',import.meta.url)));
test('opening hours are conservative',()=>{
 const mon=Date.parse('2026-12-28T10:00Z');
 assert.equal(openingStatus('Mo-Fr 09:00-11:00',mon,40),'open');
 assert.equal(openingStatus('Mo-Fr 09:00-11:00',mon,70),'closed');
 assert.equal(openingStatus('PH off; Mo-Fr 09:00-17:00',mon,40),'unknown');
 assert.equal(openingStatus('Su 22:00-11:00',mon,40),'open');
});

function assertDistinct(routes){
 for(let i=0;i<routes.length;i++){
  const a=routes[i].stops.map(s=>s.id);
  assert.equal(new Set(a).size,a.length);
  for(let j=0;j<i;j++){
   const b=routes[j].stops.map(s=>s.id), shared=a.filter(x=>b.includes(x)).length;
   const expected=Math.max(1,Math.ceil(Math.min(a.length,b.length)*.3));
   assert.ok(a.length-shared>=expected&&b.length-shared>=expected,'alternatives are substantially different');
  }
 }
}
test('short accessible walk returns only distinct real feasible options',()=>{
 const city={version:1,bounds:[-.02,-.02,.02,.02],nodes:[
  0,0,0,3000,3000,0,0,-3000,-3000,0,3000,3000,-3000,-3000
 ],edges:[0,1,3300,3,0,2,3300,3,0,3,3300,3,0,4,3300,3,0,5,4600,7,0,6,4600,3],
 places:[[0,.003],[.003,0],[0,-.003],[-.003,0],[.003,.003],[-.003,-.003]].map(([lat,lon],i)=>({
  osm_id:'n'+(i+1),name:'Stop '+(i+1),lat,lon,category:'sights',
  hours:i===2?'Tu 09:00-17:00':'24/7',fee:i===3?'yes':'no',wheelchair:'yes'
 }))};
 const graph=new Graph(city), req={lat:0,lon:0,minutes:60,start:'2026-12-28T10:00',round_trip:true,accessible:true,free_only:true,excluded:['n6'],pace:'normal',lang:'en',categories:['sights'],max_stops:1};
 const result=createPlan(city,graph,req),routes=[result,...result.alternatives];
 assert.equal(routes.length,2);
 assertDistinct(routes);
 assert.deepEqual(new Set(routes.flatMap(r=>r.stops.map(s=>s.id))),new Set(['n1','n2']));
 for(const r of routes){assert.equal(r.geometry.length,3);assert.ok(r.total_minutes<=60)}
 const lone=createPlan(city,graph,{...req,excluded:['n2','n6']});
 assert.equal(lone.alternatives.length,0);
});
test('reordering the same stops is not an alternative',()=>{
 const points=[{},...Array.from({length:2},()=>({category:'sights',score:2,hours:'24/7'}))];
 const matrix=points.map((_,i)=>points.map((_,j)=>i===j?0:60));
 const primary=choosePaths(points,matrix,Date.parse('2026-12-28T10:00Z'),120,true,3,[],1)[0];
 assert.equal(primary.length,2);
 assert.equal(choosePaths(points,matrix,Date.parse('2026-12-28T10:00Z'),120,true,3,[primary]).length,0);
});
for(const meta of manifest.cities)test(meta.id+' real city graph, timed loop and local search',async()=>{
 const city=JSON.parse(gunzipSync(await fs.readFile(new URL('../data-packs/'+meta.id+'.json.gz',import.meta.url))));
 assert.equal(city.id,meta.id);
 const graph=new Graph(city);
 assert.equal(graph.n,meta.nodes);
 const candidate=city.places.find(x=>typeof x.name==='string'&&x.name.length>2);
 assert.ok(candidate);
 const found=searchPlaces(city.places,candidate.name,'en',meta.center[0],meta.center[1]);
 assert.ok(found.length);
 const plan=createPlan(city,graph,{lat:meta.center[0],lon:meta.center[1],minutes:180,start:'2026-12-30T10:00',round_trip:true,pace:'normal',lang:'ru',categories:['sights','coffee','parks','culture'],max_stops:7});
 assert.ok(plan.stops.length>=2);
 assert.ok(plan.geometry.length>2);
 assert.ok(plan.total_minutes<=180);
 assert.ok(plan.distance_km>0);
 assert.deepEqual(plan.geometry[0],[plan.start.lon,plan.start.lat]);
 assert.ok(plan.snap_distance_m>=0&&plan.snap_distance_m<=150);
 assert.equal(plan.alternatives.length,3);
 const routes=[plan,...plan.alternatives];
 assertDistinct(routes);
 for(const r of routes){
  assert.ok(r.total_minutes<=180&&r.total_minutes>=0);
  assert.ok(r.stops.length>=1&&r.stops.length<=7);
  assert.ok(r.geometry.length>2&&r.distance_km>0);
  assert.deepEqual(r.geometry[0],[r.start.lon,r.start.lat]);
  assert.deepEqual(r.geometry.at(-1),r.geometry[0]);
  assert.ok(r.stops.every(s=>s.hours_status!=='closed'&&['sights','coffee','parks','culture'].includes(s.category)));
 }
 assert.ok(plan.alternatives.every(r=>!Object.hasOwn(r,'alternatives')));
 console.log(meta.id,routes.length,'distinct walks:',routes.map(r=>r.total_minutes+' min / '+r.stops.length+' stops').join('; '));
 assert.throws(()=>createPlan(city,graph,{lat:-60,lon:150,minutes:180,start:'2026-12-30T10:00',categories:['sights']}),/outside/);
});
