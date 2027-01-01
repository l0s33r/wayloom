/** GeoNames country shards: no live geocoding, no accounts, no data sent while searching. */
const root=new URL(import.meta.env.BASE_URL,location.origin);
let index,config,shards=new Map();
export const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/ё/g,'е').trim();
export async function worldIndex(){
 if(index)return index;
 const r=await fetch(new URL('world/index.json',root));if(!r.ok)throw Error('World catalog unavailable');
 const data=await r.json();if(data.version!==1||!Array.isArray(data.countries))throw Error('Invalid catalog');
 return index=data;
}
export async function worldEnabled(){
 if(config!==undefined)return config;
 try{const r=await fetch(new URL('world-config.json',root),{cache:'no-store'});if(!r.ok)return config=false;return config=(await r.json()).enabled===true}
 catch{return config=false}
}
export async function countryCities(cc){
 if(!/^[A-Z]{2}$/.test(cc))throw Error('Invalid country');
 if(shards.has(cc))return shards.get(cc);
 const r=await fetch(new URL('world/'+cc+'.json.gz',root));
 if(r.status===404)return [];
 if(!r.ok)throw Error('Country unavailable');
 const data=await r.arrayBuffer();if(data.byteLength>2_000_000)throw Error('Country data too large');
 const bytes=new Uint8Array(data);let raw=data;
 if(bytes[0]===31&&bytes[1]===139)raw=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(raw.byteLength>12_000_000)throw Error('Country data too large');
 const rows=JSON.parse(new TextDecoder().decode(raw));if(!Array.isArray(rows))throw Error('Invalid country data');
 if(shards.size>=3)shards.delete(shards.keys().next().value);shards.set(cc,rows);return rows;
}
export function countrySearch(rows,q){
 const words=norm(q).split(/\s+/).filter(Boolean);
 const matching=rows.filter(row=>words.every(w=>norm(row.slice(1,4).join(' ')).includes(w)));
 const query=norm(q);if(query)matching.sort((a,b)=>Number(b.slice(1,4).some(x=>norm(x)===query))-Number(a.slice(1,4).some(x=>norm(x)===query))||b[7]-a[7]||a[1].localeCompare(b[1]));
 return matching.slice(0,30);
}
export async function prepareWorldCity(cc,geoId){
 if(!/^[A-Z]{2}$/.test(cc)||!Number.isSafeInteger(geoId)||geoId<1)throw Error('Invalid city');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),420000);
 try{const r=await fetch(new URL('world/prepare',root),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({country:cc,id:geoId}),signal:controller.signal});
 if(!r.ok)throw Object.assign(Error('World preparation failed'),{status:r.status});return await r.json()}finally{clearTimeout(timer)}
}
