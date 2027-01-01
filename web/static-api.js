/** Browser-local adapter: transactional city switches preserve the previous usable graph. */
import {graphURL,mapURL,isReady} from './offline.js';
import {liveMeta,decodeCoordinateId} from './live-city.js';
const root=new URL(import.meta.env.BASE_URL,location.origin);
let catalog=null,selected=null,active=null,serial=0,generation=0;
const error=(msg,status=503)=>Object.assign(new Error(msg),{status});
function stop(ctx){if(!ctx)return;ctx.worker.terminate();for(const [id,p] of ctx.waiting){clearTimeout(p.timer);p.reject(error('City changed'));ctx.waiting.delete(id)}}
function createWorker(){
 const worker=new Worker(new URL('./static-worker.js',import.meta.url),{type:'module'}),ctx={worker,waiting:new Map()};
 worker.onmessage=({data})=>{const p=ctx.waiting.get(data.id);if(!p)return;clearTimeout(p.timer);ctx.waiting.delete(data.id);if(data.error)p.reject(error(data.error,data.error==='outside'?404:data.error==='noRoute'?422:503));else p.resolve(data.result)};
 worker.onerror=()=>{if(active===ctx)active=null;stop(ctx)};return ctx;
}
function call(ctx,action,params,timeout=30000){return new Promise((resolve,reject)=>{if(!ctx){reject(error('City data not loaded'));return}const id=++serial;const timer=setTimeout(()=>{ctx.waiting.delete(id);reject(error('City processing timed out'));if(active===ctx)active=null;stop(ctx)},timeout);ctx.waiting.set(id,{resolve,reject,timer});ctx.worker.postMessage({id,action,params})})}
const metadataOK=c=>c&&/^[a-z0-9-]+$/.test(c.id)&&Array.isArray(c.bounds)&&c.bounds.length===4&&c.bounds.every(Number.isFinite)&&/^[a-f0-9]{64}$/.test(c.sha256)&&Array.isArray(c.center)&&c.center.length===2&&c.center.every(Number.isFinite)&&typeof c.name==='string'&&typeof c.name_ru==='string';
const isLiveId=id=>/^live-[a-z]{2}-\d+$/.test(id||'');
const liveOK=c=>c?.live===true&&isLiveId(c.id)&&Array.isArray(c.bounds)&&c.bounds.length===4&&c.bounds.every(Number.isFinite)&&Array.isArray(c.center)&&c.center.length===2&&c.center.every(Number.isFinite)&&typeof c.name==='string'&&typeof c.name_ru==='string';
function rememberLive(){try{localStorage.setItem('wayloom-live-cities',JSON.stringify(catalog.filter(liveOK).slice(-8)))}catch{}}
export async function registerLive(c){await listCities();if(!liveOK(c))throw error('Invalid live city');const i=catalog.findIndex(x=>x.id===c.id);if(i<0){catalog.push(c);rememberLive()}else catalog[i]={...catalog[i],...c};return c}
export function registerCity(c){
 if(!catalog||!metadataOK(c)||!/^g-[a-z]{2}-\d+$/.test(c.id))throw error('Invalid world pack');
 const i=catalog.findIndex(x=>x.id===c.id);if(i<0)catalog.push(c);else catalog[i]=c;
 try{localStorage.setItem('wayloom-world-packs',JSON.stringify(catalog.filter(x=>/^g-[a-z]{2}-\d+$/.test(x.id)).slice(-12)))}catch{}
}
export async function listCities(){if(catalog)return catalog;const r=await fetch(new URL('packs/index.json',root),{cache:'no-cache'});if(!r.ok)throw error('No city catalog');const obj=await r.json();if(!Array.isArray(obj.cities)||!obj.cities.length)throw error('No cities installed');catalog=obj.cities.filter(c=>/^[a-z0-9-]+$/.test(c.id)&&Array.isArray(c.bounds)&&c.bounds.length===4&&/^[a-f0-9]{64}$/.test(c.sha256));if(!catalog.length)throw error('No cities installed');
 try{const saved=JSON.parse(localStorage.getItem('wayloom-world-packs')||'[]');if(Array.isArray(saved))for(const c of saved.slice(-12))if(metadataOK(c)&&/^g-[a-z]{2}-\d+$/.test(c.id)&&!catalog.some(x=>x.id===c.id))catalog.push(c)}catch{}
 try{const saved=JSON.parse(localStorage.getItem('wayloom-live-cities')||'[]');if(Array.isArray(saved))for(const c of saved.slice(-8))if(liveOK(c)&&!catalog.some(x=>x.id===c.id))catalog.push(c)}catch{}
 return catalog}
export async function loadCity(id){
 const cities=await listCities();let next=cities.find(c=>c.id===id);
 if(!next&&isLiveId(id)){
  const [,cc,geo]=id.split('-'),{countryCities,worldIndex}=await import('./world-catalog.js');
  const country=cc.toUpperCase();
  if(country==='ZZ')next=await registerLive(decodeCoordinateId(geo));
  else{const row=(await countryCities(country)).find(x=>x[0]===Number(geo));if(!row)throw error('Unknown locality',404);next=await registerLive(liveMeta(country,row,(await worldIndex()).countries.find(c=>c[0]===country)?.[1]));}
 }
 if(!next&&id)throw error('City unavailable',404);
 next??=cities[0];
 if(!navigator.onLine&&!(await isReady(next))){if(id)throw error('City not cached');for(const c of cities)if(await isReady(c)){next=c;break}}
 if(selected?.id===next.id&&active)return config();
 const gen=++generation,ctx=createWorker();
 try{
  const result=next.live?await call(ctx,'load-live',next,165000):await call(ctx,'load-url',{url:graphURL(next),sha256:next.sha256},60000);
  if(result.id!==next.id||(!next.live&&(result.nodes!==next.nodes||result.places!==next.places)))throw error('City pack identity mismatch');
  if(gen!==generation)throw error('City changed');
  stop(active);active=ctx;selected={...next,...result};if(next.live){const i=catalog.findIndex(x=>x.id===next.id);catalog[i]={...next,places:result.places,nodes:result.nodes,built_at:result.built_at};rememberLive()}return config();
 }catch(e){stop(ctx);throw e}
}
function config(){
 if(!selected)return {catalog:null,map_ready:false,cities:catalog||[],static_mode:true};
 return {catalog:{coverage:selected.name,coverage_ru:selected.name_ru,places:selected.places,source:selected.source,license:selected.license||'ODbL-1.0'},city:selected.id,cities:catalog,map_ready:true,map_url:selected.live?null:mapURL(selected),live_map:selected.live_map,asset_base:new URL('maps/assets/',root).href,static_mode:true,pack_size:selected.size,bounds:selected.bounds};
}
export async function staticRequest(path,options={}){
 if(path==='/api/config'){await listCities();return selected?config():loadCity(null)}
 if(path.startsWith('/api/search?')){const params=new URLSearchParams(path.split('?')[1]);const q=params.get('q')||'';const lat=params.has('lat')?Number(params.get('lat')):undefined,lon=params.has('lon')?Number(params.get('lon')):undefined;return call(active,'search',{q,lat,lon,lang:params.get('lang')||'en'})}
 if(path==='/api/plan')return call(active,'plan',JSON.parse(options.body),30000);
 throw error('Unknown local request',404)
}
