/** GitHub Pages adapter. Fetch selected data bundle only; calculations stay in a Web Worker. */
const root=new URL(import.meta.env.BASE_URL,location.origin);
let catalog=null,selected=null,worker=null,serial=0;
const waiting=new Map();
const error=(msg,status=503)=>Object.assign(new Error(msg),{status});
function stop(){if(worker){worker.terminate();worker=null}for(const [id,p] of waiting){clearTimeout(p.timer);p.reject(error('City changed'));waiting.delete(id)}}
function createWorker(){
 worker=new Worker(new URL('./static-worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data})=>{const p=waiting.get(data.id);if(!p)return;clearTimeout(p.timer);waiting.delete(data.id);if(data.error)p.reject(error(data.error,data.error==='outside'?404:data.error==='noRoute'?422:503));else p.resolve(data.result)};
 worker.onerror=()=>stop();
}
function call(action,params,timeout=30000){return new Promise((resolve,reject)=>{if(!worker){reject(error('City data not loaded'));return}const id=++serial;const timer=setTimeout(()=>{waiting.delete(id);reject(error('City processing timed out'));stop()},timeout);waiting.set(id,{resolve,reject,timer});worker.postMessage({id,action,params})})}
async function index(){if(catalog)return catalog;const r=await fetch(new URL('packs/index.json',root),{cache:'no-cache'});if(!r.ok)throw error('No city catalog');const obj=await r.json();if(!Array.isArray(obj.cities)||!obj.cities.length)throw error('No cities installed');catalog=obj.cities.filter(c=>/^[a-z0-9-]+$/.test(c.id)&&Array.isArray(c.bounds)&&c.bounds.length===4);if(!catalog.length)throw error('No cities installed');return catalog}
export async function loadCity(id){
 const cities=await index();const next=cities.find(c=>c.id===id)||cities[0];if(selected?.id===next.id&&worker)return config();
 selected=null;stop();createWorker();const result=await call('load-url',{url:new URL('packs/'+next.id+'/city.json.gz',root).href},60000);
 if(result.id!==next.id)throw error('City pack identity mismatch');
 selected={...next,...result};return config();
}
function config(){
 if(!selected)return {catalog:null,map_ready:false,cities:catalog||[],static_mode:true};
 return {catalog:{coverage:selected.name,coverage_ru:selected.name_ru,places:selected.places,source:selected.source,license:'ODbL-1.0'},
 city:selected.id,cities:catalog,map_ready:true,map_url:new URL('packs/'+selected.id+'/base.pmtiles',root).href,
 asset_base:new URL('maps/assets/',root).href,static_mode:true,pack_size:selected.size,bounds:selected.bounds};
}
export async function staticRequest(path,options={}){
 if(path==='/api/config'){await index();return selected?config():loadCity(null)}
 if(path.startsWith('/api/search?')){const params=new URLSearchParams(path.split('?')[1]);const q=params.get('q')||'';const lat=params.has('lat')?Number(params.get('lat')):undefined,lon=params.has('lon')?Number(params.get('lon')):undefined;return call('search',{q,lat,lon,lang:params.get('lang')||'en'})}
 if(path==='/api/plan')return call('plan',JSON.parse(options.body),30000);
 throw error('Unknown local request',404)
}
