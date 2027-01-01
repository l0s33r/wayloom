import test from 'node:test';
import assert from 'node:assert/strict';
import {compileOverture,segmentFlags,placeCategory} from '../web/overture.js';
import {Graph} from '../web/static-worker.js';
const meta={id:'live-zz-1',bounds:[-1,-1,1,1],center:[0,0],name:'Test area',name_ru:'Test area'};
test('conservative pedestrian access and no fabricated metadata',()=>{
 assert.equal(segmentFlags({subtype:'road',class:'motorway'}),0);
 assert.equal(segmentFlags({subtype:'road',class:'primary'}),0);
 assert.equal(segmentFlags({subtype:'road',class:'residential',access_restrictions:[{access_type:'denied',when:{mode:['foot']}}]}),0);
 assert.equal(segmentFlags({subtype:'road',class:'residential',road_flags:[{values:['is_under_construction']}]}),0);
 assert.ok(segmentFlags({subtype:'road',class:'residential',access_restrictions:[{access_type:'denied',when:{mode:['motor_vehicle']}}]}));
 assert.equal(placeCategory({basic_category:'historic_site'}),'sights');
 assert.equal(placeCategory({basic_category:'coffee_shop'}),'coffee');
 assert.equal(placeCategory({basic_category:'office_park'}),null);
});
test('crossing geometries do not create imaginary intersections',()=>{
 const x=[[-.003,0],[-.002,0],[-.001,0],[0,0],[.001,0],[.002,0],[.003,0]];
 const y=[[0,-.003],[0,-.002],[0,-.001],[0,0],[0,.001],[0,.002],[0,.003]];
 const rows=[x,y].map((coordinates,i)=>({id:'s'+i,subtype:'road',class:'footway',geometry:{type:'LineString',coordinates},connectors:[{connector_id:'a'+i,at:0},{connector_id:'b'+i,at:1}]}));
 const cs=rows.flatMap((r,i)=>[{id:'a'+i,geometry:{type:'Point',coordinates:r.geometry.coordinates[0]}},{id:'b'+i,geometry:{type:'Point',coordinates:r.geometry.coordinates.at(-1)}}]);
 const p=[{id:'00000000-0000-0000-0000-000000000001',geometry:{type:'Point',coordinates:[.001,0]},names:{primary:'Test cafe'},basic_category:'coffee_shop',confidence:1}];
 const pack=compileOverture(rows,cs,p,meta,'test'),g=new Graph(pack);
 const atZero=[];for(let i=0;i<g.n;i++)if(g.point(i).every(x=>x===0))atZero.push(i);
 assert.equal(atZero.length,2);assert.notEqual(g.component[atZero[0]],g.component[atZero[1]]);
 assert.equal(pack.places[0].hours,null);
 // Only a shared, official connector reference can join these roads.
 const joined=rows.map(r=>({...r,connectors:[...r.connectors,{connector_id:'shared',at:.5}]}));
 const g2=new Graph(compileOverture(joined,[...cs,{id:'shared',geometry:{type:'Point',coordinates:[0,0]}}],p,meta,'test'));
 assert.equal(new Set(g2.component).size,1);
});
