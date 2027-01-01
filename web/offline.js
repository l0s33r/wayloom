import {LIVE_CACHE,cacheKey} from './live-city.js';
/** Explicit, checksum-verified local downloads; don't fetch other cities in the background. */
const base=new URL(import.meta.env.BASE_URL,location.origin);
const CITY='wayloom-city-v1',MAP_ASSETS='wayloom-assets-v1',META='wayloom-meta-v1';
export const graphURL=c=>new URL('packs/'+c.id+'/city.json.gz?v='+c.sha256,base).href;
export const mapURL=c=>new URL('packs/'+c.id+'/'+(/^[a-z0-9-]+\.pmtiles$/.test(c.map_file||'')?c.map_file:'base.pmtiles'),base).href;
const marker=c=>new URL('packs/'+c.id+'/offline-ready?v='+c.sha256+(c.map_sha256||''),base).href;
const assetMarker=m=>new URL('maps/assets/offline-ready?v='+m.asset_sha256,base).href;
let manifest;
export function supported(){return Boolean('serviceWorker' in navigator&&'caches' in window&&'DecompressionStream' in window&&crypto.subtle)}
export async function init(){
 if(!supported())return false;
 await navigator.serviceWorker.register(new URL('sw.js',base),{scope:base.pathname});
 await navigator.serviceWorker.ready;
 try{const r=await fetch(new URL('packs/index.json',base),{cache:'no-cache'});if(r.ok)await (await caches.open(META)).put(new URL('packs/index.json',base),r)}catch{}
 return true;
}
async function meta(){
 if(manifest)return manifest;
 const r=await fetch(new URL('offline-manifest.json',base));
 if(!r.ok)throw Error('Offline manifest unavailable');
 const m=await r.json();if(!/^[a-f0-9]{64}$/.test(m.asset_sha256)||!Number.isSafeInteger(m.asset_size))throw Error('Invalid offline manifest');
 return manifest=m;
}
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
async function verified(url,size,hash,type){
 if(!Number.isSafeInteger(size)||size<1||size>80000000||!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid download manifest');
 const r=await fetch(url,{cache:'reload',credentials:'same-origin'});if(!r.ok||r.status!==200)throw Error('Download interrupted');
 const data=await r.arrayBuffer();
 if(data.byteLength!==size||hex(await crypto.subtle.digest('SHA-256',data))!==hash)throw Error('Download integrity check failed');
 return new Response(data,{headers:{'Content-Type':type,'Content-Length':String(size)}});
}
export async function isReady(c){
 try{
  if(!supported())return false;
  if(c.live)return Boolean(await (await caches.open(LIVE_CACHE)).match(cacheKey(c.id,location.origin)));
  const m=await meta(),city=await caches.open(CITY),a=await caches.open(MAP_ASSETS);
  return Boolean(await city.match(marker(c))&&await city.match(graphURL(c))&&await city.match(mapURL(c))&&await a.match(assetMarker(m)));
 }catch{return false}
}
export async function size(c){
 if(c.live)return NaN;
 const m=await meta(),a=await caches.open(MAP_ASSETS);
 return c.size+c.map_size+((await a.match(assetMarker(m)))?0:m.asset_size);
}
export async function remove(c){
 if(c.live){await (await caches.open(LIVE_CACHE)).delete(cacheKey(c.id,location.origin));return}
 const cache=await caches.open(CITY),prefix=new URL('packs/'+c.id+'/',base).href;
 for(const k of await cache.keys())if(k.url.startsWith(prefix))await cache.delete(k);
}
export async function clear(){await Promise.all([caches.delete(CITY),caches.delete(MAP_ASSETS),caches.delete(LIVE_CACHE)])}
export async function download(c,progress=()=>{}){
 const m=await meta(),city=await caches.open(CITY),assets=await caches.open(MAP_ASSETS);
 await remove(c);
 try{
  progress('graph');await city.put(graphURL(c),await verified(graphURL(c),c.size,c.sha256,'application/gzip'));
  progress('map');await city.put(mapURL(c),await verified(mapURL(c),c.map_size,c.map_sha256,'application/octet-stream'));
  if(!(await assets.match(assetMarker(m)))){
   progress('assets');
   const r=await verified(new URL('maps/assets/offline.json.gz',base),m.asset_size,m.asset_sha256,'application/gzip');
   const files=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
   if(!Array.isArray(files)||files.length>2000)throw Error('Invalid map assets');
   for(const [name,value] of files){
    if(typeof name!=='string'||name.includes('..')||!/^maps\/assets\/(fonts|sprites)\//.test(name)||typeof value!=='string')throw Error('Invalid map asset');
    const bytes=Uint8Array.from(atob(value),x=>x.charCodeAt(0)),type=name.endsWith('.png')?'image/png':name.endsWith('.json')?'application/json':'application/x-protobuf';
    await assets.put(new URL(name,base),new Response(bytes,{headers:{'Content-Type':type}}));
   }
   await assets.put(assetMarker(m),new Response('ready'));
  }
  await city.put(marker(c),new Response('ready'));progress('ready');
  if(navigator.storage?.persist)await navigator.storage.persist().catch(()=>false);
 }catch(e){await remove(c);throw e}
}
