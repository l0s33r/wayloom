/* Static Wayloom: build_pages.py replaces the deployment version below. */
const VERSION='__BUILD_VERSION__';
const SHELL='wayloom-shell-'+VERSION,CITY='wayloom-city-v1',MAP_ASSETS='wayloom-assets-v1',META='wayloom-meta-v1';
const root=new URL('./',self.location.href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const r=await fetch(new URL('offline-manifest.json',root),{cache:'reload'});
 if(!r.ok)throw Error('App manifest unavailable');
 const m=await r.json();if(m.version!==VERSION)throw Error('App changed during installation');
 const c=await caches.open(SHELL);
 try{
  await c.addAll(m.shell.map(p=>new URL(p,root).href));
  await c.put(new URL('offline-manifest.json',root),new Response(JSON.stringify(m),{headers:{'Content-Type':'application/json'}}));
  await self.skipWaiting();
 }catch(err){await caches.delete(SHELL);throw err}
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const n of await caches.keys())if(n.startsWith('wayloom-shell-')&&n!==SHELL)await caches.delete(n);
 await self.clients.claim();
})()));
async function range(req,res){
 const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range')||'');
 if(!m)return res;
 const blob=await res.blob(),start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),blob.size-1):blob.size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=blob.size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
 const h=new Headers(res.headers);h.delete('Content-Encoding');h.set('Content-Range',`bytes ${start}-${end}/${blob.size}`);h.set('Content-Length',String(end-start+1));h.set('Accept-Ranges','bytes');
 return new Response(blob.slice(start,end+1),{status:206,headers:h});
}
async function networkIndex(req){
 const c=await caches.open(META);
 try{const response=await fetch(req);if(response.ok){await c.put(req,response.clone());return response}return (await c.match(req))||response}
 catch{return (await c.match(req))||Response.error()}
}
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
 const p=u.pathname.slice(root.pathname.length);
 if(p==='packs/index.json'){e.respondWith(networkIndex(req));return}
 if(req.mode==='navigate'&&(p===''||p==='index.html')){
  e.respondWith((async()=>(await (await caches.open(SHELL)).match(new URL('index.html',root)))||fetch(req))());return
 }
 if(/^packs\/[a-z0-9-]+\/(city\.json\.gz|base(?:-[a-f0-9]{16})?\.pmtiles)$/.test(p)){
  e.respondWith((async()=>{
   if(req.cache!=='reload'){
    const c=await caches.open(CITY),r=await c.match(u.href,{ignoreVary:true});
    if(r)return req.headers.has('range')?range(req,r):r;
   }
   return fetch(req)
  })());return
 }
 if(p.startsWith('maps/assets/')&&p!=='maps/assets/offline.json.gz'){
  e.respondWith((async()=>(await (await caches.open(MAP_ASSETS)).match(u.href,{ignoreVary:true}))||fetch(req))());return
 }
 if(p==='offline-manifest.json'||p.startsWith('assets/')||p.startsWith('icons/')||p==='favicon.svg'||p==='manifest.webmanifest'){
  e.respondWith((async()=>(await (await caches.open(SHELL)).match(req,{ignoreSearch:true}))||fetch(req))());
 }
});
