/** A single explicit cold-city retrieval from static open cloud data.
 * No retry/failover loop, no synthetic success if the source fails.
 */
import {liveMeta,fetchLivePack} from '../web/live-city.js';
import {Graph,createPlan} from '../web/static-worker.js';
const meta=liveMeta('IS',[3413829,'Reykjavik','Reykjavik','Рейкьявик',64.14598,-21.94224,'Atlantic/Reykjavik',139000],'Iceland');
for(const provider of ['overture']){
 try{
  const pack=await fetchLivePack({...meta,provider},{origin:'https://l0s33r.github.io',fetcher:(url,init)=>fetch(url,{...init,headers:{...init.headers,'User-Agent':'Wayloom integration smoke (https://github.com/l0s33r/wayloom)','Origin':'https://l0s33r.github.io'}})});
  const graph=new Graph(pack);
  const r=createPlan(pack,graph,{lat:meta.center[0],lon:meta.center[1],minutes:180,start:'2027-01-02T10:00',round_trip:true,pace:'normal',lang:'en',categories:['sights','coffee','parks','culture'],max_stops:7});
  if(!r.stops.length||r.geometry.length<2||r.total_minutes>180)throw Error('No valid route');
  console.log('Live source:',provider,pack.download_bytes,'bytes,',graph.n,'nodes',pack.places.length,'POIs',1+r.alternatives.length,'walks');
  process.exit(0);
 }catch(e){console.error(provider,e.message)}
}
console.error('No permitted live provider responded with a feasible city graph. The packaged maps and replay tests are independent.');
process.exit(1);
