import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {boundsFor,liveMeta,queryFor,compileLive,walkFlags,restricted,fetchLivePack} from '../web/live-city.js';
import {Graph,createPlan} from '../web/static-worker.js';
const meta=liveMeta('AD',[3041563,'Andorra la Vella','Andorra la Vella','Андорра-ла-Велья',42.50779,1.52109,'Europe/Andorra',20000],'Andorra');meta.provider='coffee';
test('bounded query includes actual way node ids and tagged barriers',()=>{
 assert.ok(meta.bounds[0]<meta.center[1]&&meta.bounds[2]>meta.center[1]);
 assert.ok(boundsFor(64,-22)[2]-boundsFor(64,-22)[0]<.2);
 assert.throws(()=>boundsFor(90,0));
 const q=queryFor(meta.bounds);assert.match(q,/node\(w.roads\);out body qt/);assert.match(q,/timeout:35/);
 assert.equal(walkFlags({highway:'motorway'}),0);
 assert.equal(walkFlags({highway:'residential',foot:'no'}),0);
 assert.equal(walkFlags({highway:'primary'}),0);
 assert.equal(walkFlags({highway:'residential','oneway:foot':'-1'}),2);
 assert.equal(restricted({barrier:'gate'}),true);
 assert.equal(restricted({barrier:'gate',foot:'yes'}),false);
});
test('refuse incomplete and empty data instead of creating fake routes',()=>{
 assert.throws(()=>compileLive({remark:'timeout',elements:[]},meta),/Incomplete/);
 assert.throws(()=>compileLive({elements:[]},meta),/Not enough/);
});
test('provider failure is not retried automatically',async()=>{
 let calls=0;
 const options={origin:'https://example.test',online:true,fetcher:async(url,init)=>{calls++;assert.equal(init.method,'POST');assert.equal(init.credentials,'omit');assert.match(init.body.get('data'),/\.roads/);return new Response('busy',{status:504})}};
 await assert.rejects(fetchLivePack(meta,options),/504/);assert.equal(calls,1);
});
test('real OSM replay builds weighted pedestrian network and distinct walks', {skip:!process.env.WAYLOOM_LIVE_FIXTURE},async()=>{
 const data=JSON.parse(await fs.readFile(process.env.WAYLOOM_LIVE_FIXTURE,'utf8'));
 const pack=compileLive(data,meta),graph=new Graph(pack);
 assert.ok(graph.n>1000);assert.ok(pack.places.length>10);
 const r=createPlan(pack,graph,{lat:meta.center[0],lon:meta.center[1],minutes:180,start:'2027-01-02T10:00',round_trip:true,pace:'normal',lang:'en',categories:['sights','coffee','parks','culture'],max_stops:7});
 const routes=[r,...r.alternatives];assert.equal(routes.length,4);for(const route of routes){assert.ok(route.total_minutes<=180&&route.geometry.length>2);assert.deepEqual(route.geometry[0],route.geometry.at(-1))}
 console.log('Live replay:',graph.n,'nodes',pack.places.length,'POIs',routes.length,'walks');
});
test('arbitrary area ids round trip without a server or directory lookup',async()=>{
 const {coordinateMeta,decodeCoordinateId}=await import('../web/live-city.js');
 for(const [lat,lon] of [[64.146,-21.942],[-33.924,18.424],[0,179.999],[-85,-180],[85,180]]){
  const c=coordinateMeta(lat,lon);assert.deepEqual(decodeCoordinateId(c.id.split('-').at(-1)),c)
 }
});
test('cached real map reused offline and not re-requested', {skip:!process.env.WAYLOOM_LIVE_FIXTURE},async()=>{
 const body=await fs.readFile(process.env.WAYLOOM_LIVE_FIXTURE,'utf8'),entries=new Map(),storage={open:async()=>({match:async id=>entries.get(id)?.clone(),put:async(id,r)=>entries.set(id,r.clone()),delete:async id=>entries.delete(id),keys:async()=>[...entries.keys()]})};let requests=0;
 const options={origin:'https://example.test',online:true,cacheStorage:storage,fetcher:async()=>{requests++;return new Response(body,{status:200})}};
 const first=await fetchLivePack(meta,options),second=await fetchLivePack(meta,{...options,online:false});
 assert.equal(requests,1);assert.deepEqual(second.nodes,first.nodes);assert.deepEqual(second.map,first.map);
});
