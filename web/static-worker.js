import {fetchLivePack} from './live-city.js';
/** Browser-local routing, confined to the installed, openly licensed city graph. */
const STAY={culture:40,sights:20,parks:25,views:20,coffee:25,food:45,shops:20,art:25};
const DAYS=['Mo','Tu','We','Th','Fr','Sa','Su'];
const MIN=60000;
const rad=Math.PI/180;
export function distance(a,b){const x=(b[0]-a[0])*rad,y=(b[1]-a[1])*rad;const h=Math.sin(x/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(y/2)**2;return 6371009*2*Math.asin(Math.min(1,Math.sqrt(h)))}
export function openingStatus(hours,arrival,stay){
 if(!hours)return'unknown';if(hours.trim()==='24/7')return'open';
 const intervals=[];
 for(const raw of hours.split(';')){
  const m=raw.trim().match(/^(?:(\w{2}(?:-\w{2})?(?:,\w{2}(?:-\w{2})?)*)\s+)?(\d{2}:\d{2}-\d{2}:\d{2}(?:,\d{2}:\d{2}-\d{2}:\d{2})*)$/);
  if(!m)return'unknown';let days=new Set([0,1,2,3,4,5,6]);
  if(m[1]){days=new Set();for(const d of m[1].split(',')){const [a,b=a]=d.split('-');const i=DAYS.indexOf(a),j=DAYS.indexOf(b);if(i<0||j<0)return'unknown';for(let k=0;k<=(j-i+7)%7;k++)days.add((i+k)%7)}}
  for(const time of m[2].split(',')){const [a,b]=time.split('-').map(x=>x.split(':').map(Number));if([a,b].some(([h,min])=>h<0||h>24||min<0||min>59||(h===24&&min!==0)))return'unknown';let start=a[0]*60+a[1],end=b[0]*60+b[1];if(start===end)return'unknown';if(end<start)end+=1440;intervals.push({days,start,end})}
 }
 const dt=new Date(arrival),midnight=Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate());
 for(const base of [midnight-1440*MIN,midnight]){const weekday=(new Date(base).getUTCDay()+6)%7;for(const x of intervals){if(x.days.has(weekday)&&base+x.start*MIN<=arrival&&arrival+stay*MIN<=base+x.end*MIN)return'open'}}
 return'closed';
}
class Heap{
 constructor(){this.ids=[];this.values=[]}
 push(id,value){let i=this.ids.length;this.ids.push(id);this.values.push(value);while(i){const p=(i-1)>>1;if(this.values[p]<=value)break;this.ids[i]=this.ids[p];this.values[i]=this.values[p];i=p}this.ids[i]=id;this.values[i]=value}
 pop(){const id=this.ids[0],value=this.values[0],lastId=this.ids.pop(),lastVal=this.values.pop();if(this.ids.length){let i=0;while(2*i+1<this.ids.length){let c=2*i+1;if(c+1<this.ids.length&&this.values[c+1]<this.values[c])c++;if(this.values[c]>=lastVal)break;this.ids[i]=this.ids[c];this.values[i]=this.values[c];i=c}this.ids[i]=lastId;this.values[i]=lastVal}return[id,value]}
 get size(){return this.ids.length}
}
export class Graph{
 constructor(pack){
  if(pack.version!==1||!Array.isArray(pack.nodes)||pack.nodes.length%2||!Array.isArray(pack.edges)||pack.edges.length%4||pack.nodes.length>1600000||pack.edges.length>6400000)throw Error('Invalid city graph');
  this.nodes=Int32Array.from(pack.nodes);const n=this.nodes.length/2;let counts=new Uint32Array(n+1);const e=pack.edges;
  for(let i=0;i<e.length;i+=4){const [a,b,d,f]=e.slice(i,i+4);if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=n||b>=n||!Number.isFinite(d)||d<=0||!Number.isInteger(f)||!(f&3))throw Error('Invalid graph edge');if(f&1)counts[a+1]++;if(f&2)counts[b+1]++}
  for(let i=1;i<=n;i++)counts[i]+=counts[i-1];this.offset=counts;const size=counts[n];this.to=new Uint32Array(size);this.meters=new Float32Array(size);this.flags=new Uint8Array(size);const cursor=counts.slice(0,n);
  // Track weakly connected components; a tiny disconnected sidewalk or plaza
  // must not crowd every viable attraction out of the candidate list.
  const parent=new Uint32Array(n),weights=new Uint32Array(n).fill(1);
  for(let i=0;i<n;i++)parent[i]=i;
  const root=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x]}return x};
  const join=(a,b)=>{a=root(a);b=root(b);if(a===b)return;if(weights[a]<weights[b])[a,b]=[b,a];parent[b]=a;weights[a]+=weights[b]};
  const add=(a,b,d,f)=>{const j=cursor[a]++;this.to[j]=b;this.meters[j]=d/10;this.flags[j]=f};
  for(let i=0;i<e.length;i+=4){const a=e[i],b=e[i+1],d=e[i+2],f=e[i+3];if(f&1)add(a,b,d,f);if(f&2)add(b,a,d,f);join(a,b)}
  this.component=Uint32Array.from(parent,(_,i)=>root(i));this.componentSizes=weights;this.n=n;
 }
 point(n){return[this.nodes[n*2]/1e6,this.nodes[n*2+1]/1e6]}
 coord(n){const p=this.point(n);return[p[1],p[0]]}
 snap(p,accessible=false,maxDistance=180,component=null,minSize=0){
  let best=-1,bestD=Infinity;const scale=Math.cos(p[0]*rad);
  for(let i=0;i<this.n;i++){if(this.offset[i]===this.offset[i+1]||(component!==null&&this.component[i]!==component)||this.componentSizes[this.component[i]]<minSize)continue;const dy=this.nodes[i*2]/1e6-p[0],dx=(this.nodes[i*2+1]/1e6-p[1])*scale;const d=dy*dy+dx*dx;if(d>=bestD)continue;
   if(accessible){let ok=false;for(let j=this.offset[i];j<this.offset[i+1];j++)if(!(this.flags[j]&28)){ok=true;break}if(!ok)continue}
   best=i;bestD=d;
  }
  return best>=0&&distance(p,this.point(best))<=maxDistance?best:-1;
 }
 paths(source,targets,speed,accessible,limit,keep=false){
  const n=this.n,dist=new Float64Array(n);dist.fill(Infinity);dist[source]=0;
  const prev=keep?new Int32Array(n).fill(-1):null,prevEdge=keep?new Int32Array(n).fill(-1):null;
  const needed=new Set(targets),found=new Map(),heap=new Heap();heap.push(source,0);
  while(heap.size&&needed.size){const [u,d]=heap.pop();if(d!==dist[u])continue;if(d>limit)break;if(needed.delete(u))found.set(u,d);
   for(let j=this.offset[u];j<this.offset[u+1];j++){const flags=this.flags[j];if(accessible&&(flags&28))continue;const v=this.to[j];const weight=this.meters[j]/(speed/3.6)*(flags&4?1.7:flags&8?1.22:1);const nd=d+weight;if(nd<dist[v]&&nd<=limit){dist[v]=nd;if(keep){prev[v]=u;prevEdge[v]=j}heap.push(v,nd)}}
  }
  return{found,prev,prevEdge};
 }
 leg(src,dest,speed,accessible,limit){
  if(src===dest)return{seconds:0,km:0,geometry:[this.coord(src),this.coord(src)]};
  const r=this.paths(src,[dest],speed,accessible,limit,true);if(!r.found.has(dest))return null;
  let n=dest,meters=0,path=[];while(n!==src){path.push(this.coord(n));const e=r.prevEdge[n];if(e<0)return null;meters+=this.meters[e];n=r.prev[n];if(path.length>this.n)return null}path.push(this.coord(src));path.reverse();
  return {seconds:r.found.get(dest),km:meters/1000,geometry:path};
 }
}
const normalize=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export function searchPlaces(places,q,lang,lat,lon){
 const words=normalize(q).trim().split(/\s+/).filter(Boolean).slice(0,8);
 if(!words.length)return[];
 return places.filter(p=>words.every(w=>normalize([p.name,p.name_en,p.name_ru,p.detail].join(' ')).includes(w)))
  .map(p=>({...p,original_name:p.name,name:p['name_'+lang]||p.name,id:p.osm_id}))
  .sort((a,b)=>{if(Number.isFinite(lat)&&Number.isFinite(lon))return distance([lat,lon],[a.lat,a.lon])-distance([lat,lon],[b.lat,b.lon]);return(a.category==='city'?-1:0)-(b.category==='city'?-1:0)||normalize(a.name).length-normalize(b.name).length})
  .slice(0,12);
}
// Reject reordered duplicates, subsets, and near-identical stop combinations.
function distinct(path,previous){
 const ids=new Set(path);
 return previous.every(other=>{
  const shared=other.filter(i=>ids.has(i)).length;
  const difference=Math.max(1,Math.ceil(Math.min(path.length,other.length)*.3));
  return path.length-shared>=difference&&other.length-shared>=difference;
 });
}
const MAX_ALTERNATIVES=3, BEAM_WIDTH=72;
const rank=(a,b)=>b.priority-a.priority||b.score-a.score||a.elapsed-b.elapsed;
// Re-run a bounded beam with a soft reuse penalty after each accepted itinerary.
// Keep journeys with different last stops alive, since time windows and directed
// pedestrian edges can make two orders of the same set behave differently.
export function choosePaths(points,matrix,start,minutes,loop,maxStops,previous=[],limit=8){
 let beam=[{path:[],elapsed:0,score:0,priority:0,counts:[]}];
 const totalBudget=minutes*60,used=new Map(),eligible=new Map();
 for(const path of previous)for(const i of path)used.set(i,(used.get(i)||0)+1);
 for(let step=0;step<maxStops;step++){
  const next=new Map();
  for(const state of beam){const from=state.path.at(-1)??0;
   for(let j=1;j<points.length;j++){if(state.path.includes(j))continue;const p=points[j],travel=matrix[from][j],back=loop?matrix[j][0]:0;if(!Number.isFinite(travel+back))continue;
    const arrival=state.elapsed+Math.ceil(travel),finish=arrival+STAY[p.category]*60;if(finish+Math.ceil(back)>totalBudget)continue;
    const status=openingStatus(p.hours,start+arrival*1000,STAY[p.category]);if(status==='closed')continue;
    const count=state.counts.filter(c=>c===p.category).length,value=(p.score||1)+(count===0?.7:-.35*count)+(status==='open'?.2:-.12);
    const candidate={path:[...state.path,j],elapsed:finish,score:state.score+value,priority:state.priority+value-.85*(used.get(j)||0),counts:[...state.counts,p.category]};
    const signature=[...candidate.path].sort((a,b)=>a-b).join(',');
    const stateKey=signature+':'+j,old=next.get(stateKey);
    if(!old||rank(candidate,old)<0)next.set(stateKey,candidate);
    if(distinct(candidate.path,previous)){
     const current=eligible.get(signature);
     if(!current||rank(candidate,current)<0)eligible.set(signature,candidate);
    }
   }
  }
  if(!next.size)break;
  beam=[...next.values()].sort(rank).slice(0,BEAM_WIDTH);
 }
 return [...eligible.values()].sort(rank).slice(0,limit).map(s=>s.path);
}
export function choose(points,matrix,start,minutes,loop,maxStops){
 return choosePaths(points,matrix,start,minutes,loop,maxStops,[],1)[0]||[];
}
const fmt=t=>new Date(t).toISOString().slice(0,16);
export function createPlan(pack,graph,req){
 const {lat,lon,minutes,round_trip:loop,pace,accessible,lang}=req, [w,s,e,n]=pack.bounds;
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<s||lat>n||lon<w||lon>e)throw new Error('outside');
 if(!Number.isInteger(minutes)||minutes<30||minutes>480||!Array.isArray(req.categories)||!req.categories.length)throw Error('invalid');
 const start=Date.parse(req.start+'Z');if(!Number.isFinite(start))throw Error('invalid');
 const categories=[...new Set(req.categories.filter(c=>Object.hasOwn(STAY,c)))];if(!categories.length)throw Error('invalid');
 let origin=graph.snap([lat,lon],accessible,150);if(origin<0)throw Error('noRoute');
 // Prefer a connected walking network when the nearest mapped fragment has
 // virtually no paths. Report the actual graph start; never invent a link.
 if(graph.componentSizes[graph.component[origin]]<50){const other=graph.snap([lat,lon],accessible,150,null,50);if(other>=0)origin=other}
 const component=graph.component[origin],mappedStart=graph.point(origin),snapDistance=Math.round(distance([lat,lon],mappedStart));
 let speed={relaxed:3.4,normal:4.6,brisk:5.5}[pace]||4.6;if(accessible)speed=Math.min(speed,3.8);
 const radius=Math.max(600,Math.min(8000,speed*minutes/60*1000*(loop?.48:.68))), excluded=new Set(req.excluded||[]), byCat=Object.fromEntries(categories.map(c=>[c,[]]));
 for(const p of pack.places){if(!byCat[p.category]||excluded.has(p.osm_id)||(req.free_only&&p.fee!=='no')||(accessible&&p.wheelchair!=='yes'))continue;
  const d=distance([lat,lon],[p.lat,p.lon]);if(d<20||d>radius)continue;
  byCat[p.category].push({...p,name:p['name_'+lang]||p.name,score:1+Math.min(p.prominence||0,3)*.35-d/radius*.35,d});
 }
 // Mix top-ranked POIs with nearby distinct neighborhoods instead of
 // overwhelming the matrix with branches clustered around a single street.
 const cap=24;
 for(const values of Object.values(byCat))values.sort((a,b)=>b.score-a.score||a.d-b.d);
 const points=[{lat,lon,node:origin}],nodesSeen=new Set([origin]),names=new Set();
 const selected=Object.fromEntries(categories.map(c=>[c,[]]));
 const pools=Object.fromEntries(categories.map(c=>[c,byCat[c].slice(0,70)]));
 for(let i=0;i<70&&points.length<=cap;i++){
  let remaining=false;
  for(const key of categories){
   const pool=pools[key], chosen=selected[key];
   if(!pool.length)continue;remaining=true;
   const spread=p=>p.score-(chosen.length?.32*Math.max(0,1-Math.min(...chosen.map(q=>distance([p.lat,p.lon],[q.lat,q.lon])))/350):0);
   let best=0,bestScore=spread(pool[0]);
   for(let k=1;k<pool.length;k++){const value=spread(pool[k]);if(value>bestScore){best=k;bestScore=value}}
   const [p]=pool.splice(best,1);
   const name=normalize(p.name),node=graph.snap([p.lat,p.lon],accessible,180,component);
   if(node<0||nodesSeen.has(node)||names.has(name))continue;
   nodesSeen.add(node);names.add(name);selected[key].push(p);points.push({...p,node});
   if(points.length>cap)break;
  }
  if(!remaining)break;
 }
 if(points.length<2)throw Error('noRoute');
 const ids=points.map(p=>p.node);const matrix=ids.map(src=>{const r=graph.paths(src,ids,speed,accessible,minutes*60);return ids.map(id=>r.found.get(id)??Infinity)});
 const maxStops=Math.max(1,Math.min(9,Number.isInteger(req.max_stops)?req.max_stops:7));
 const legCache=new Map();
 const getLeg=(a,b)=>{
  const key=a+':'+b;
  if(!legCache.has(key))legCache.set(key,graph.leg(points[a].node,points[b].node,speed,accessible,minutes*60));
  return legCache.get(key);
 };
 const render=path=>{
  const sequence=[0,...path,...(loop?[0]:[])],legs=[],geometry=[],stops=[];let total=0,km=0,walking=0;
  for(let i=1;i<sequence.length;i++){
   const leg=getLeg(sequence[i-1],sequence[i]);if(!leg)return null;
   legs.push(leg);walking+=leg.seconds;total+=Math.ceil(leg.seconds);km+=leg.km;geometry.push(...(geometry.length?leg.geometry.slice(1):leg.geometry));
   if(sequence[i]!==0){const p=points[sequence[i]],stay=STAY[p.category],arrival=start+total*1000,status=openingStatus(p.hours,arrival,stay);if(status==='closed')return null;
    stops.push({id:p.osm_id,name:p.name,category:p.category,lat:p.lat,lon:p.lon,arrival:fmt(arrival),stay,walk_minutes:Math.ceil(leg.seconds/60),distance_km:Math.round(leg.km*100)/100,hours:p.hours,hours_status:status,fee:p.fee||'unknown',wheelchair:p.wheelchair||'unknown',detail:p.detail});total+=stay*60;
   }
  }
  if(total>minutes*60||geometry.length<2||!stops.length)return null;
  return {stops,geometry,distance_km:Math.round(km*100)/100,walk_minutes:Math.ceil(walking/60),total_minutes:Math.ceil(total/60),end:fmt(start+total*1000),round_trip:loop,return_minutes:loop?Math.ceil(legs.at(-1).seconds/60):0,budget_minutes:minutes,start:{lat:mappedStart[0],lon:mappedStart[1]},requested_start:{lat,lon},snap_distance_m:snapDistance,local_graph:true};
 };
 const paths=[],routes=[];
 while(routes.length<=MAX_ALTERNATIVES){
  let accepted=false;
  for(const path of choosePaths(points,matrix,start,minutes,loop,maxStops,paths)){
   const route=render(path);if(!route)continue;
   routes.push(route);paths.push(path);accepted=true;break;
  }
  if(!accepted)break;
 }
 if(!routes.length)throw Error('noRoute');
 return {...routes[0],alternatives:routes.slice(1)};
}
let city=null,graph=null;
if(typeof self!=='undefined'&&!self.document){self.onmessage=async({data})=>{const {id,action,params}=data;try{
 if(action==='load-live'){
  const parsed=await fetchLivePack(params);graph=new Graph(parsed);city={...parsed,nodes:undefined,edges:undefined,map:undefined};self.postMessage({id,result:{places:city.places.length,nodes:graph.n,id:city.id,live_map:parsed.map,built_at:parsed.built_at,source:parsed.source,license:parsed.license,download_bytes:parsed.download_bytes}});return
 }
 if(action==='load-url'){
  const url=new URL(params.url,self.location.href);if(url.origin!==self.location.origin)throw Error('Invalid pack origin');
  const response=await fetch(url.href,{credentials:'same-origin'});if(!response.ok)throw Error('Pack unavailable');
  let buf=await response.arrayBuffer();if(buf.byteLength>18000000)throw Error('Pack too large');
  const head=new Uint8Array(buf,0,Math.min(2,buf.byteLength));
  if(head[0]===31&&head[1]===139){if(params.sha256&&crypto.subtle){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('');if(hash!==params.sha256)throw Error('City pack checksum mismatch')}const input=new Blob([buf]).stream();buf=await new Response(input.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}
  if(buf.byteLength>100000000)throw Error('Pack too large after decompression');
  const parsed=JSON.parse(new TextDecoder().decode(buf));graph=new Graph(parsed);city={...parsed,nodes:undefined,edges:undefined};self.postMessage({id,result:{places:city.places.length,nodes:graph.n,id:city.id}});return
 }
 if(action==='load'){graph=new Graph(params);city={...params,nodes:undefined,edges:undefined};self.postMessage({id,result:{places:city.places.length,nodes:graph.n,id:city.id}});return}
 if(!city||!graph)throw Error('notLoaded');
 const result=action==='search'?searchPlaces(city.places,params.q,params.lang,params.lat,params.lon):action==='plan'?createPlan(city,graph,params):null;
 self.postMessage({id,result});
 }catch(e){self.postMessage({id,error:e.message||'error'})}}}
