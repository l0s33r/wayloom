/** Browser-local adapter: transactional city switches preserve the previous usable graph. */
import {graphURL,mapURL,isReady} from './offline.js';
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
export async function listCities(){if(catalog)return catalog;const r=await fetch(new URL('packs/index.json',root),{cache:'no-cache'});if(!r.ok)throw error('No city catalog');const obj=await r.json();if(!Array.isArray(obj.cities)||!obj.cities.length)throw error('No cities installed');catalog=obj.cities.filter(c=>/^[a-z0-9-]+$/.test(c.id)&&Array.isArray(c.bounds)&&c.bounds.length===4&&/^[a-f0-9]{64}$/.test(c.sha256));if(!catalog.length)throw error('No cities installed');return catalog}
export async function loadCity(id){
 const cities=await listCities();let next=cities.find(c=>c.id===id)||cities[0];
 if(!navigator.onLine&&!(await isReady(next))){for(const c of cities)if(await isReady(c)){next=c;break}}
 if(selected?.id===next.id&&active)return config();
 const gen=++generation,ctx=createWorker();
 try{
  const result=await call(ctx,'load-url',{url:graphURL(next),sha256:next.sha256},60000);
  if(result.id!==next.id||result.nodes!==next.nodes||result.places!==next.places)throw error('City pack identity mismatch');
  if(gen!==generation)throw error('City changed');
  stop(active);active=ctx;selected={...next,...result};return config();
 }catch(e){stop(ctx);throw e}
}
function config(){
 if(!selected)return {catalog:null,map_ready:false,cities:catalog||[],static_mode:true};
 return {catalog:{coverage:selected.name,coverage_ru:selected.name_ru,places:selected.places,source:selected.source,license:'ODbL-1.0'},city:selected.id,cities:catalog,map_ready:true,map_url:mapURL(selected),asset_base:new URL('maps/assets/',root).href,static_mode:true,pack_size:selected.size,bounds:selected.bounds};
}
export async function staticRequest(path,options={}){
 if(path==='/api/config'){await listCities();return selected?config():loadCity(null)}
 if(path.startsWith('/api/search?')){const params=new URLSearchParams(path.split('?')[1]);const q=params.get('q')||'';const lat=params.has('lat')?Number(params.get('lat')):undefined,lon=params.has('lon')?Number(params.get('lon')):undefined;return call(active,'search',{q,lat,lon,lang:params.get('lang')||'en'})}
 if(path==='/api/plan')return call(active,'plan',JSON.parse(options.body),30000);
 throw error('Unknown local request',404)
}
