/** Browser-range retrieval of Overture's open GeoParquet release.
 * This is static cloud data, not a routing or map-query API. Read only the
 * intersecting files and bounding-box row groups. Connector ids are the only
 * basis for junctions; coincident roads on different levels never join.
 */
import {parquetMetadataAsync,parquetReadObjects} from 'hyparquet';
import {compressors} from 'hyparquet-compressors';
const STAC='https://stac.overturemaps.org/';
const MAX_BYTES=75_000_000,MAX_GROUPS=32;
const allowedHost='overturemaps-us-west-2.s3.us-west-2.amazonaws.com';
const text=(x,n=250)=>typeof x==='string'?x.trim().slice(0,n)||null:null;
const intersects=(b,[w,s,e,n])=>b&&b.xmin<=e&&b.xmax>=w&&b.ymin<=n&&b.ymax>=s;
const inside=([x,y],[w,s,e,n])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=w&&x<=e&&y>=s&&y<=n;
const coordKey=p=>p[0].toFixed(7)+','+p[1].toFixed(7);
const rad=Math.PI/180;
function meters(a,b){const x=(b[1]-a[1])*rad,y=(b[0]-a[0])*rad;return 6371009*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(x/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(y/2)**2)))}
const WALK=new Set(['footway','pedestrian','living_street','residential','unclassified','service','path','steps','track','tertiary','road']);
const BUSY=new Set(['primary','secondary','trunk','cycleway']);
const ROUGH=new Set(['unpaved','ground','dirt','earth','mud','sand','gravel','grass','cobblestone','sett','compacted','fine_gravel']);
const relevant=when=>!when?.mode?.length||when.mode.includes('foot')||when.mode.includes('pedestrian');
export function segmentFlags(r){
 if(r.subtype!=='road'||(!WALK.has(r.class)&&!BUSY.has(r.class)))return 0;
 const sub=[r.subclass,...(r.subclass_rules||[]).map(x=>x.value)];
 if(sub.some(x=>['driveway','parking_aisle','drive_through','link'].includes(x)))return 0;
 const flags=(r.road_flags||[]).flatMap(x=>x.values||[]);
 if(flags.some(x=>['is_under_construction','is_motorway','is_disused','is_abandoned','is_closed'].includes(x)))return 0;
 let explicit=false;
 for(const rule of r.access_restrictions||[]){
  const w=rule.when||{};if(!relevant(w)||w.vehicle?.length)continue;
  // Conditional or purpose-limited permission cannot be assessed locally.
  if(rule.access_type!=='allowed'||w.recognized?.length||w.using?.length||w.during||w.heading)return 0;
  if(w.mode?.includes('foot')&&!rule.between)explicit=true;
 }
 if(BUSY.has(r.class)&&!explicit)return 0;
 if((r.prohibited_transitions||[]).some(x=>relevant(x.when)))return 0;
 let f=3;
 if(r.class==='steps'||sub.includes('steps'))f|=4|16;
 if(r.class==='track'||(r.road_surface||[]).some(x=>ROUGH.has(x.value)))f|=8;
 return f;
}
export function placeCategory(p){
 const values=[p.basic_category,p.taxonomy?.primary,...(p.taxonomy?.hierarchy||[])].filter(x=>typeof x==='string').map(x=>x.toLowerCase());
 const any=re=>values.some(v=>re.test(v));
 if(any(/(^|_)(coffee_shop|cafe|coffeehouse|tea_house|ice_cream)(_|$)/))return'coffee';
 if(any(/(^|_)(museum|theater|theatre|art_gallery|gallery|planetarium|arts_center|cultural_center)(_|$)/))return'culture';
 if(any(/(^|_)(viewpoint|observatory|scenic_lookout|observation_deck)(_|$)/))return'views';
 if(any(/(^|_)(park|garden|nature_reserve|botanical_garden)(_|$)/)&&!any(/parking|trailer|office_park|amusement/))return'parks';
 if(any(/(^|_)(historic_site|landmark|tourist_attraction|monument|castle|church|cathedral|place_of_worship|aquarium|zoo|amusement_park)(_|$)/))return'sights';
 if(any(/(^|_)(artwork|public_art|sculpture)(_|$)/))return'art';
 if(any(/(^|_)(restaurant|fast_food|food_court|pub|bar|diner)(_|$)/))return'food';
 if(any(/(^|_)(bookstore|book_store|bakery|gift_shop|marketplace|antique_store|craft_store|flowers_and_gifts_store)(_|$)/))return'shops';
 return null;
}
export function compileOverture(segments,connectors,placeRows,meta,release){
 const shared=new Map(),nodes=[],edges=[],ids=new Map(),features=[],places=[];
 for(const c of connectors){const p=c.geometry?.coordinates;if(c.geometry?.type==='Point'&&typeof c.id==='string'&&inside(p,meta.bounds))shared.set(c.id,p)}
 function index(key,p){if(!ids.has(key)){ids.set(key,nodes.length/2);nodes.push(Math.round(p[1]*1e6),Math.round(p[0]*1e6))}return ids.get(key)}
 for(const r of segments){
  const f=segmentFlags(r),coords=r.geometry?.coordinates;
  if(!f||r.geometry?.type!=='LineString'||!Array.isArray(coords)||coords.length<2||!Array.isArray(r.connectors)||r.connectors.length<2)continue;
  const byCoord=new Map(),ambiguous=new Set();
  for(const c of r.connectors){const p=shared.get(c.connector_id);if(!p)continue;const key=coordKey(p);if(byCoord.has(key)&&byCoord.get(key)!==c.connector_id)ambiguous.add(key);else byCoord.set(key,c.connector_id)}
  let prev=null,part=[];
  const flush=()=>{if(part.length>=2)features.push({type:'Feature',properties:{kind:r.class},geometry:{type:'LineString',coordinates:part}});part=[]};
  for(let i=0;i<coords.length;i++){
   const p=coords[i],key=coordKey(p);
   if(!inside(p,meta.bounds)||ambiguous.has(key)){prev=null;flush();continue}
   // Segment-private geometry vertices do not connect at coincident coordinates.
   const nodeKey=byCoord.has(key)?'c:'+byCoord.get(key):'s:'+r.id+':'+i;
   if(prev){const d=Math.round(meters(prev.p,p)*10);if(d>0&&d<250000){edges.push(index(prev.key,prev.p),index(nodeKey,p),d,f);if(!part.length)part.push(prev.p);part.push(p)}else flush()}
   prev={p,key:nodeKey};
  }
  flush();
 }
 const used=new Set();
 for(const r of placeRows){const p=r.geometry?.coordinates,name=text(r.names?.primary),category=placeCategory(r);
  if(!name||!category||r.geometry?.type!=='Point'||!inside(p,meta.bounds)||r.operating_status==='permanently_closed'||r.operating_status==='temporarily_closed'||r.confidence!=null&&r.confidence<.45||!/^[-a-f0-9]{36}$/.test(r.id)||used.has(r.id))continue;
  used.add(r.id);const local={};for(const rule of r.names?.rules||[])if(['en','ru'].includes(rule.language)&&typeof rule.value==='string')local[rule.language]=text(rule.value);
  const a={osm_id:'o'+r.id,name,name_en:local.en||null,name_ru:local.ru||null,category,lon:p[0],lat:p[1],hours:null,fee:null,wheelchair:null,detail:null,prominence:r.confidence>=.9?1:0};
  places.push(a);features.push({type:'Feature',properties:{name,category},geometry:{type:'Point',coordinates:p}});
 }
 if(nodes.length<20||edges.length<40||!places.length||nodes.length>800000||edges.length>3200000||places.length>25000)throw Error('Insufficient or oversized Overture map');
 return {...meta,version:1,source:'Overture Maps '+release,license:'ODbL-1.0 / CDLA-Permissive-2.0 / Apache-2.0 / CC0-1.0',built_at:new Date().toISOString(),nodes,edges,places,map:{type:'FeatureCollection',features},release};
}

const cols={
 segment:['id','geometry','bbox','subtype','class','connectors','access_restrictions','road_flags','road_surface','subclass','subclass_rules','prohibited_transitions'],
 connector:['id','geometry','bbox'],
 place:['id','geometry','bbox','names','basic_category','taxonomy','confidence','operating_status']
};
function groupIntersects(g,bounds){
 const stats={};for(const c of g.columns){const m=c.meta_data;if(m.path_in_schema[0]==='bbox')stats[m.path_in_schema.at(-1)]=m.statistics;}
 const bbox={xmin:stats.xmin?.min,xmax:stats.xmax?.max,ymin:stats.ymin?.min,ymax:stats.ymax?.max};
 // If statistics are missing, do not misrepresent a partial graph.
 if(!Object.values(bbox).every(Number.isFinite))throw Error('Missing spatial row-group index');
 return intersects(bbox,bounds);
}
export async function fetchOverture(meta,{fetcher=fetch,signal}={}){
 let bytes=0,groups=0,requests=0,reserved=0,running=0;const queue=[];
 async function acquire(){if(running>=6){await new Promise(r=>queue.push(r))}else running++}
 function releaseSlot(){const next=queue.shift();if(next)next();else running--}
 const init={credentials:'omit',referrerPolicy:'origin',signal};
 async function get(url,range=null,size=null){
  if(++requests>240)throw Error('Map request budget exceeded');
  const budget=range?range[1]-range[0]:2_000_000;if(bytes+reserved+budget>MAX_BYTES)throw Error('Map download budget exceeded');reserved+=budget;
  await acquire();try{const res=await fetcher(url,{...init,...(range?{headers:{Range:'bytes='+range[0]+'-'+(range[1]-1)}}:{})});
  const expected=range?range[1]-range[0]:Number(res.headers.get('content-length')||0);
  if(!res.ok||(range&&res.status!==206)||expected>MAX_BYTES-bytes||(!range&&expected>2_000_000)){await res.body?.cancel().catch(()=>{});throw Error('Map archive HTTP '+res.status)}
  if(range){const c=res.headers.get('content-range');if(c!==`bytes ${range[0]}-${range[1]-1}/${size}`){await res.body?.cancel().catch(()=>{});throw Error('Map archive did not honor range')}}
  const buf=await res.arrayBuffer();bytes+=buf.byteLength;if(bytes>MAX_BYTES||range&&buf.byteLength!==expected||!range&&buf.byteLength>2_000_000)throw Error('Map archive size mismatch');return buf;}finally{reserved-=budget;releaseSlot()}
 }
 const root=JSON.parse(new TextDecoder().decode(await get(STAC+'catalog.json'))),release=root.latest;
 if(!/^20\d\d-\d\d-\d\d\.\d+$/.test(release))throw Error('Invalid public dataset release');
 const index=await get(STAC+release+'/collections.parquet');
 const items=await parquetReadObjects({file:index,compressors,columns:['collection','assets','bbox']});
 const result={segment:[],connector:[],place:[]};
 for(const item of items){
  const type=item.collection;if(!Object.hasOwn(cols,type)||!intersects(item.bbox,meta.bounds))continue;
  const url=new URL(item.assets?.aws?.href),size=Number(item.assets?.aws?.['file:size']);
  if(url.protocol!=='https:'||url.hostname!==allowedHost||!url.pathname.startsWith('/release/'+release+'/')||!Number.isSafeInteger(size)||size<=8)throw Error('Invalid public dataset file');
  const file={byteLength:size,slice:(start,end)=>get(url.href,[start,end??size],size)};
  const metadata=await parquetMetadataAsync(file);
  let offset=0;
  for(const g of metadata.row_groups){
   const count=Number(g.num_rows),begin=offset;offset+=count;
   if(!groupIntersects(g,meta.bounds))continue;
   if(++groups>MAX_GROUPS||count>150000)throw Error('Too many intersecting map row groups');
   const rows=await parquetReadObjects({file,metadata,compressors,columns:cols[type],rowStart:begin,rowEnd:offset});
   for(const r of rows)if(intersects(r.bbox,meta.bounds))result[type].push(r);
   if(result[type].length>150000)throw Error('Map area too dense');
  }
 }
 const pack=compileOverture(result.segment,result.connector,result.place,meta,release);
 return {...pack,download_bytes:bytes};
}
