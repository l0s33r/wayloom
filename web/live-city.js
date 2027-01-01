/** On-demand OSM data, fetched only for an explicitly selected locality.
 * Private.coffee documents permitted app use: https://overpass.private.coffee/
 * Never auto-retry or rotate endpoints; cache one compact area per selection.
 */
export const LIVE_CACHE='wayloom-live-v1';
export const ENDPOINT='https://overpass.private.coffee/api/interpreter';
export const PROVIDERS=Object.freeze({coffee:ENDPOINT,vk:'https://maps.mail.ru/osm/tools/overpass/api/interpreter'});
const WALK=new Set('footway pedestrian living_street residential unclassified service path steps track tertiary road'.split(' '));
const BUSY=new Set('primary secondary trunk primary_link secondary_link trunk_link tertiary_link'.split(' '));
const ALLOW=new Set(['yes','designated','permissive','official']);
const DENY=new Set(['no','private','customers','military','destination','permit','delivery']);
const ROUGH=new Set('ground dirt earth mud sand gravel unpaved grass cobblestone sett'.split(' '));
const BLOCK=new Set('wall fence hedge retaining_wall jersey_barrier block gate lift_gate swing_gate turnstile'.split(' '));
const clean=(value,n=250)=>typeof value==='string'?value.replace(/\0/g,'').trim().slice(0,n)||null:null;
const inside=(lat,lon,[w,s,e,n])=>Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=s&&lat<=n&&lon>=w&&lon<=e;
export function boundsFor(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)throw Error('Invalid locality');
 // Small city-centre window, around 5 x 5 km, scaled by longitude.
 const dy=.023,dx=Math.min(.18,dy/Math.cos(lat*Math.PI/180));
 return [Math.max(-180,lon-dx),Math.max(-85,lat-dy),Math.min(180,lon+dx),Math.min(85,lat+dy)].map(x=>Number(x.toFixed(5)));
}
export function liveMeta(cc,row,country=''){
 if(!/^[A-Z]{2}$/.test(cc)||!Array.isArray(row)||!Number.isSafeInteger(row[0])||row[0]<1)throw Error('Invalid city');
 return {id:'live-'+cc.toLowerCase()+'-'+row[0],name:clean(row[1])||'Locality',name_ru:clean(row[3])||clean(row[1])||'Locality',country:clean(country)||cc,country_ru:cc==='ZZ'?'Координаты':new Intl.DisplayNames(['ru'],{type:'region'}).of(cc)||cc,center:[row[4],row[5]],bounds:boundsFor(row[4],row[5]),timezone:clean(row[6],100),source:'OpenStreetMap via Private.coffee Overpass',live:true};
}
// Coordinates cover localities missing from the GeoNames directory. Quantize
// to ~100m so these ids are compact and reproducible across shared links.
const COLS=360001;
export function coordinateMeta(lat,lon){
 boundsFor(lat,lon);const a=Math.round((lat+85)*1000),b=Math.round((lon+180)*1000);
 return liveMeta('ZZ',[a*COLS+b+1,'Map area','Map area','Область карты',a/1000-85,b/1000-180,null,0],'Coordinates');
}
export function decodeCoordinateId(id){
 const v=Number(id)-1;if(!Number.isSafeInteger(v)||v<0||v>=170001*COLS)throw Error('Invalid area');
 return coordinateMeta(Math.floor(v/COLS)/1000-85,(v%COLS)/1000-180);
}
export function queryFor(bounds){
 const [w,s,e,n]=bounds;if(!bounds.every(Number.isFinite)||w< -180||e>180||s< -85||n>85||w>=e||s>=n||e-w>.361||n-s>.047)throw Error('Invalid map bounds');const b=[s,w,n,e].join(',');
 // One request; preserve original OSM node ids and tags (including barriers).
 return '[out:json][timeout:35][maxsize:100000000];'+
 'way["highway"~"^('+[...WALK,...BUSY,'cycleway'].join('|')+')$"]('+b+')->.roads;'+
 '.roads out body qt;node(w.roads);out body qt;'+
 '(nwr["name"]["tourism"]('+b+');nwr["name"]["historic"]('+b+');nwr["name"]["artwork_type"]('+b+');'+
 'nwr["name"]["amenity"~"^(theatre|arts_centre|planetarium|place_of_worship|cafe|ice_cream|restaurant|fast_food|food_court|pub|marketplace)$"]('+b+');'+
 'nwr["name"]["leisure"~"^(park|garden|nature_reserve)$"]('+b+');nwr["name"]["shop"~"^(books|bakery|gift|craft|antiques|marketplace)$"]('+b+');'+
 ');out center qt;';
}
export function walkFlags(t={}){
 const h=t.highway,foot=t.foot,access=t.access;
 if(t['foot:conditional']||t['access:conditional']||t['oneway:foot:conditional']||DENY.has(foot)||foot==='use_sidepath'||(DENY.has(access)&&!ALLOW.has(foot))||t.motorroad==='yes')return 0;
 if(BUSY.has(h)){if(!ALLOW.has(foot)&&!['yes','both','left','right'].includes(t.sidewalk)&&t['sidewalk:both']!=='yes')return 0}
 else if(h==='cycleway'){if(!ALLOW.has(foot))return 0}
 else if(!WALK.has(h))return 0;
 if(['driveway','parking_aisle','drive-through'].includes(t.service)&&!ALLOW.has(foot)||t.sac_scale&&t.sac_scale!=='hiking')return 0;
 let f=['yes','1','true'].includes(t['oneway:foot'])?1:t['oneway:foot']==='-1'?2:3;
 if(h==='steps')f|=4|16;
 if(ROUGH.has(t.surface)||h==='track')f|=8;
 if(t.wheelchair==='no')f|=16;
 return f;
}
export function restricted(t={}){
 return DENY.has(t.foot)||(DENY.has(t.access)&&!ALLOW.has(t.foot))||Boolean(t['foot:conditional']||t['access:conditional'])||BLOCK.has(t.barrier)&&!ALLOW.has(t.foot)&&!ALLOW.has(t.access);
}
function classify(t){
 if(['private','no','customers'].includes(t.access)||t.disused==='yes'||t.abandoned==='yes')return null;
 if(t.tourism==='viewpoint')return'views';
 if(['museum','gallery'].includes(t.tourism)||['theatre','arts_centre','planetarium'].includes(t.amenity))return'culture';
 if(t.tourism==='artwork'||t.artwork_type)return'art';
 if(['park','garden','nature_reserve'].includes(t.leisure)||t.boundary==='protected_area')return'parks';
 if(t.historic&&!['no','yes'].includes(t.historic)||['attraction','zoo','aquarium','theme_park'].includes(t.tourism)||t.amenity==='place_of_worship')return'sights';
 if(['cafe','ice_cream'].includes(t.amenity))return'coffee';
 if(['restaurant','fast_food','food_court','pub'].includes(t.amenity))return'food';
 if(['books','bakery','gift','craft','antiques','marketplace'].includes(t.shop)||t.amenity==='marketplace')return'shops';
 return null;
}
function meters(a,b){
 const r=Math.PI/180,x=(b.lat-a.lat)*r,y=(b.lon-a.lon)*r;
 return 6371009*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(x/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(y/2)**2)));
}
export function compileLive(data,meta){
 if(!Array.isArray(data?.elements)||data.remark||data.elements.length>350000)throw Error('Incomplete or oversized map data');
 const osmNodes=new Map(),ways=new Map(),places=new Map(),nodes=[],edges=[],ids=new Map(),lines=[];
 for(const el of data.elements){
  if(!el||!Number.isSafeInteger(el.id))continue;
  if(el.type==='node'&&Number.isFinite(el.lat)&&Number.isFinite(el.lon))osmNodes.set(el.id,{...osmNodes.get(el.id),...el,tags:{...osmNodes.get(el.id)?.tags,...el.tags}});
  if(el.type==='way'&&Array.isArray(el.nodes))ways.set(el.id,el);
  if(!['node','way','relation'].includes(el.type))continue;
  const t=el.tags||{},category=classify(t),name=clean(t.name||t['name:en']||t['name:ru']),p=el.type==='node'?el:el.center;
  if(!category||!name||!p||!inside(p.lat,p.lon,meta.bounds))continue;
  const osm_id=el.type[0]+el.id;
  places.set(osm_id,{osm_id,name,name_en:clean(t['name:en']),name_ru:clean(t['name:ru']),category,lat:p.lat,lon:p.lon,hours:clean(t.opening_hours,400),fee:clean(t.fee,60),wheelchair:clean(t.wheelchair,60),detail:['addr:street','addr:housenumber','cuisine'].map(k=>clean(t[k])).filter(Boolean).join(', '),prominence:['wikipedia','wikidata','heritage'].filter(k=>t[k]).length});
 }
 function index(n){if(!ids.has(n.id)){ids.set(n.id,nodes.length/2);nodes.push(Math.round(n.lat*1e6),Math.round(n.lon*1e6))}return ids.get(n.id)}
 for(const way of ways.values()){
  const f=walkFlags(way.tags);if(!f)continue;
  let prev=null,segment=[];
  const flush=()=>{if(segment.length>=2)lines.push({type:'Feature',properties:{kind:way.tags?.highway||'path'},geometry:{type:'LineString',coordinates:segment}});segment=[]};
  for(const id of way.nodes){const n=osmNodes.get(id);
   if(!n||!inside(n.lat,n.lon,meta.bounds)||restricted(n.tags)){flush();prev=null;continue}
   if(prev){const d=Math.round(meters(prev,n)*10);if(d>0&&d<250000){edges.push(index(prev),index(n),d,f);if(!segment.length)segment.push([prev.lon,prev.lat]);segment.push([n.lon,n.lat])}else flush()}
   prev=n;
  }
  flush();
 }
 if(nodes.length<20||edges.length<40||!places.size)throw Error('Not enough mapped pedestrian data');
 if(nodes.length>800000||edges.length>3200000||places.size>25000)throw Error('Area too dense');
 const points=[...places.values()];
 return {...meta,version:1,license:'ODbL-1.0',built_at:new Date().toISOString(),places:points,nodes,edges,map:{type:'FeatureCollection',features:lines.concat(points.map(p=>({type:'Feature',properties:{name:p.name,category:p.category},geometry:{type:'Point',coordinates:[p.lon,p.lat]}})))}};
}
export function cacheKey(id,origin){if(!/^live-[a-z]{2}-\d+$/.test(id))throw Error('Invalid city');return new URL('/wayloom/.local/'+id,origin).href}
const MAX_BYTES=28_000_000;
async function boundedJSON(response){
 if(!response.ok)throw Error('Map provider HTTP '+response.status);
 if(Number(response.headers.get('content-length')||0)>MAX_BYTES)throw Error('Map too large');
 if(!response.body)throw Error('Map download unavailable');
 const reader=response.body.getReader(),pieces=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES)throw Error('Map too large');pieces.push(value)}}catch(e){await reader.cancel().catch(()=>{});throw e}
 const all=new Uint8Array(total);let offset=0;for(const p of pieces){all.set(p,offset);offset+=p.byteLength}
 return JSON.parse(new TextDecoder().decode(all));
}
export async function fetchLivePack(meta,{fetcher=fetch,cacheStorage=globalThis.caches,origin=globalThis.location?.origin,online=globalThis.navigator?.onLine!==false}={}){
 const key=cacheKey(meta.id,origin);let cache,old;
 try{cache=await cacheStorage?.open(LIVE_CACHE);const saved=await cache?.match(key);
  if(saved){old=await saved.json();if(old.id!==meta.id||JSON.stringify(old.bounds)!==JSON.stringify(meta.bounds)||old.version!==1||!Array.isArray(old.nodes)||!Array.isArray(old.edges)||!Array.isArray(old.places)||old.map?.type!=='FeatureCollection')old=null;
   if(old&&(!online||Date.now()-Date.parse(old.built_at)<7*86400000))return old}
 }catch{}
 if(!online)throw Error('City not cached');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),meta.provider==='coffee'||meta.provider==='vk'?55000:150000);
 try{
  // Only public city-centre bounds, never GPS coordinates or route preferences.
  let pack;
  if(meta.provider==='coffee'||meta.provider==='vk'){const body=new URLSearchParams({data:queryFor(meta.bounds)});
   const res=await fetcher(meta.provider==='vk'?PROVIDERS.vk:ENDPOINT,{method:'POST',body,signal:controller.signal,credentials:'omit',referrerPolicy:'origin'});
   pack=compileLive(await boundedJSON(res),{...meta,source:'OpenStreetMap via '+(meta.provider==='vk'?'VK Maps':'Private.coffee')+' Overpass'});
  }else{const {fetchOverture}=await import('./overture.js');pack=await fetchOverture({...meta,provider:'overture'},{fetcher,signal:controller.signal})}
  try{const json=JSON.stringify(pack);if(cache&&json.length<MAX_BYTES){await cache.delete(key);await cache.put(key,new Response(json,{headers:{'Content-Type':'application/json'}}));const keys=await cache.keys();for(const k of keys.slice(0,-4))await cache.delete(k)}}catch{}
  return pack;
 }catch(e){if(old)return old;throw e}finally{clearTimeout(timer)}
}
