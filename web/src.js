let maplibregl,pmProtocol=null,mapGeneration=0;
const STATIC=import.meta.env.MODE==='pages';
const BASE=import.meta.env.BASE_URL;
const staticAdapter=STATIC?await import('./static-api.js'):null;
const offline=STATIC?await import('./offline.js'):null;
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import './style.css';

const $=id=>document.getElementById(id);
const DICT={
 en:{brandSub:'THE WALKING ATLAS',freeBadge:'Free · no account',saved:'Saved walks',edition:'YOUR CITY, YOUR PACE',headline:'A city,<br>one walk at a time.',tagline:'Start anywhere. Tell us what makes you curious. We’ll find a walk worth taking.',loading:'Loading map data…',start:'Starting point',startHint:'Search a city, tap the map, or use your location.',time:'Time to explore',quick:'Quick · 1h',half:'Half day · 3h',day:'Long walk · 6h',departure:'Start at (local time)',interests:'What are you drawn to?',fine:'Fine-tune your walk',pace:'Walking pace',relaxed:'Relaxed',normal:'Normal',brisk:'Brisk',loop:'Return to starting point',freeOnly:'Only explicitly free places',accessible:'Wheelchair-aware route*',accessHint:'*Based on available map tags; accessibility is not guaranteed.',build:'Make my walk',disclaimer:'No tracking. No subscriptions. All routes use open map data.',mapPick:'Choose where to begin',mapClick:'Click the map to set your start',emptyMap:'Every walk begins somewhere.',emptyMapSub:'Choose a starting point and the places you want to explore.',routeKicker:'YOUR WALK',routeTitle:'An afternoon well spent.',save:'Save',share:'Share settings',print:'Print',resultNote:'Walking times are estimates. Check opening hours, entry fees, crossings and local access signs before visiting.',footer:'A little more outside.',footerFree:'No accounts, no trackers.',close:'Close',savedHint:'Stored on this device only.',search:'City or landmark',locate:'Use my location',place:'Map point',startRequired:'Choose a starting point first.',categoriesRequired:'Choose at least one interest.',noResults:'No places found in the installed map coverage.',catalogMissing:'Place catalog not installed. Ask the operator to install OSM data.',mapMissing:'Base map not installed. The walking route can still be displayed on a plain map.',mapUnsupported:'Map rendering is unavailable on this device. The route and stops still work.',planning:'Tracing your walk…',noRoute:'No walk fits these constraints. Extend the time or change interests.',routeUnavailable:'Walking routes are unavailable here. Try a starting point within the installed region.',busy:'Too many requests. Try again shortly.',error:'Something went wrong. Please try again.',coverage:'Coverage',places:'mapped places',distance:'Distance',walking:'Walking',total:'Total time',stops:'Stops',open:'Open per map hours',unknown:'Hours unknown',free:'Marked free',paid:'Fee marked',feeUnknown:'Fee unknown',stay:'Stay',walk:'Walk',return:'Return to start',showMap:'Show on map',osm:'OpenStreetMap',remove:'Skip stop',savedOk:'Walk saved on this device.',shared:'Link copied. It shares your starting point and preferences, not private account data.',exported:'GPX route downloaded.',emptySaved:'No saved walks yet.',load:'Open',delete:'Remove',savedError:'Browser storage is unavailable.',shareError:'Could not copy. You can copy the link from the address bar.',city:'City / locality',culture:'Museums & culture',sights:'Landmarks',parks:'Nature & parks',views:'Viewpoints',coffee:'Coffee',food:'Food',shops:'Local shops',art:'Art','select':'Select a location before building','gpsError':'Location is unavailable. You can choose a point on the map instead.',end:'Finish',routeNew:'A walk around',at:'at',minute:'min',hour:'h',mapAssetError:'Some map tiles or fonts could not load; check the basemap installation.'},
 ru:{brandSub:'АТЛАС ПРОГУЛОК',freeBadge:'Бесплатно · без аккаунта',saved:'Сохранённые прогулки',edition:'ТВОЙ ГОРОД, ТВОЙ ТЕМП',headline:'Город,<br>шаг за шагом.',tagline:'Начни с любой точки. Выбери то, что интересно, и мы соберём прогулку, ради которой стоит выйти из дома.',loading:'Загружаем данные карты…',start:'Откуда начать',startHint:'Найди город, отметь точку на карте или используй геолокацию.',time:'Сколько есть времени',quick:'Быстро · 1 ч',half:'Полдня · 3 ч',day:'Надолго · 6 ч',departure:'Начало (местное время)',interests:'Что хочется увидеть?',fine:'Настроить прогулку',pace:'Темп ходьбы',relaxed:'Спокойный',normal:'Обычный',brisk:'Быстрый',loop:'Вернуться в начальную точку',freeOnly:'Только места с явной отметкой «бесплатно»',accessible:'Учитывать доступность коляски*',accessHint:'*По данным карты; фактическая доступность не гарантируется.',build:'Построить прогулку',disclaimer:'Без слежки, подписок и аккаунтов. Открытые картографические данные.',mapPick:'Выбери начало прогулки',mapClick:'Нажми на карту, чтобы выбрать начало',emptyMap:'Каждая прогулка с чего-то начинается.',emptyMapSub:'Выбери точку старта и интересы.',routeKicker:'ТВОЯ ПРОГУЛКА',routeTitle:'Время, проведённое не зря.',save:'Сохранить',share:'Поделиться настройками',print:'Печать',resultNote:'Время ходьбы приблизительное. Проверь часы работы, стоимость входа, переходы и местные ограничения перед посещением.',footer:'Чуть больше времени на улице.',footerFree:'Без аккаунтов и трекеров.',close:'Закрыть',savedHint:'Сохраняются только на этом устройстве.',search:'Город или место',locate:'Моя геолокация',place:'Точка на карте',startRequired:'Сначала выбери точку старта.',categoriesRequired:'Выбери хотя бы один интерес.',noResults:'В загруженной области таких мест нет.',catalogMissing:'Каталог мест не установлен. Нужна загрузка данных OSM на сервер.',mapMissing:'Подложка карты не установлена. Пеший маршрут можно отобразить на пустой карте.',mapUnsupported:'Устройство не поддерживает отображение карты. Маршрут и список мест доступны.',planning:'Собираем прогулку…',noRoute:'Маршрут не укладывается в ограничения. Увеличь время или измени интересы.',routeUnavailable:'Пешие маршруты здесь недоступны. Выбери начало внутри загруженной области.',busy:'Слишком много запросов. Попробуй чуть позже.',error:'Что-то не получилось. Попробуй ещё раз.',coverage:'Область',places:'мест на карте',distance:'Дистанция',walking:'Пешком',total:'Всего времени',stops:'Остановки',open:'Открыто по данным карты',unknown:'Часы неизвестны',free:'Отмечено бесплатным',paid:'Отмечена плата',feeUnknown:'Цена неизвестна',stay:'На месте',walk:'Пешком',return:'Возвращение к старту',showMap:'На карте',osm:'OpenStreetMap',remove:'Пропустить',savedOk:'Прогулка сохранена на устройстве.',shared:'Ссылка скопирована: в ней начальная точка и настройки, без личных данных аккаунта.',exported:'GPX-маршрут скачан.',emptySaved:'Нет сохранённых прогулок.',load:'Открыть',delete:'Удалить',savedError:'Хранилище браузера недоступно.',shareError:'Не удалось скопировать. Скопируй ссылку из адресной строки.',city:'Город / район',culture:'Музеи и культура',sights:'Достопримечательности',parks:'Парки и природа',views:'Смотровые',coffee:'Кофе',food:'Еда',shops:'Местные магазинчики',art:'Искусство',select:'Выбери точку старта',gpsError:'Геолокация недоступна. Выбери точку на карте.',end:'Финиш',routeNew:'Прогулка:',at:'в',minute:'мин',hour:'ч',mapAssetError:'Не загрузились некоторые тайлы или шрифты. Проверь установку подложки карты.'}
};
let lang;
try{lang=localStorage.getItem('wayloom-lang')==='ru'?'ru':(localStorage.getItem('wayloom-lang')==='en'?'en':navigator.language.startsWith('ru')?'ru':'en')}catch{lang='en'}
const STATIC_TEXT={
 en:{chooseCity:'Quick-start maps',cityHint:'A compact city pack, downloaded only when selected. The walk is calculated on this device.',outside:'This starting point is outside the selected city pack. Choose another city or a point inside the map.',staticNote:'The Pages version uses a conservative pedestrian graph compiled from OSM. Check crossings, access signs and current opening hours. Additional cities use live public map data.',pack:'city data',packLoading:'Loading city data…'},
 ru:{chooseCity:'Карты быстрого старта',cityHint:'Компактные данные загружаются только для выбранного города. Маршрут рассчитывается на твоём устройстве.',outside:'Точка старта за пределами выбранного набора. Выбери другой город или точку внутри карты.',staticNote:'Версия Pages использует локальный граф пешеходных путей OSM. Проверяй переходы, доступ и часы работы на месте. Для остальных городов данные загружаются по запросу.',pack:'данные города',packLoading:'Загружаем данные города…'}
};
const OFFLINE_TEXT={
 en:{filterCities:'Find a city…',allCities:'recent / preloaded maps',offlineReady:'Available offline',offlineNotReady:'Online city',offlineSave:'Download city',offlineRemove:'Remove download',offlineClear:'Clear downloads',install:'Install app',offlineHint:'Keep this city’s map and route data on your device. Browsers may clear stored files if space runs low.',offlineInstallHint:'Install from your browser menu (iPhone: Share → Add to Home Screen).',offlineGraph:'Downloading walking graph…',offlineMap:'Downloading complete city map…',offlineAssets:'Preparing offline map labels…',offlineFailed:'Offline download failed. Check connection and free storage, then retry.',offlineCleared:'Downloaded maps and graphs removed.',offlineConfirm:'Remove all downloaded city data? Your saved walks stay on this device.',noCityMatch:'No other installed city matches',localDeparture:'Start at (city local time)',cityNotAvailable:'This location is outside all installed cities.',cityUnavailable:'This city is unavailable offline. Download it while online first.',packUnavailable:'Could not load a city. Check your connection or select a downloaded city.',offlineWorking:'Preparing…'},
 ru:{filterCities:'Найти город…',allCities:'загруженных и готовых карт',offlineReady:'Доступно офлайн',offlineNotReady:'Город онлайн',offlineSave:'Скачать город',offlineRemove:'Удалить загрузку',offlineClear:'Удалить загрузки',install:'Установить приложение',offlineHint:'Сохрани карту и данные маршрутов на устройстве. Браузер может удалить файлы при нехватке памяти.',offlineInstallHint:'Установка через меню браузера (iPhone: Поделиться → На экран Домой).',offlineGraph:'Загружаем пешеходные пути…',offlineMap:'Загружаем всю карту города…',offlineAssets:'Готовим офлайн-подписи карты…',offlineFailed:'Не удалось скачать город. Проверь интернет и свободное место, затем повтори.',offlineCleared:'Загруженные карты и пути удалены.',offlineConfirm:'Удалить данные всех загруженных городов? Сохранённые прогулки останутся на устройстве.',noCityMatch:'Других подходящих городов нет',localDeparture:'Начало (местное время города)',cityNotAvailable:'Точка находится за пределами доступных городов.',cityUnavailable:'Город недоступен офлайн. Сначала загрузи его с интернетом.',packUnavailable:'Не удалось загрузить город. Проверь интернет или выбери скачанный город.',offlineWorking:'Подготовка…'}
};
const EXTRAS={en:{maxStops:'Maximum stops',copyWalk:'Copy itinerary',copiedWalk:'Itinerary copied. You can share it in any chat.',copyFailed:'Could not copy. Use Share settings or GPX instead.',snapped:'The mapped walking route starts approximately {m} m from your selected point. Find a safe way to its start; no connecting segment is assumed.'},ru:{maxStops:'Максимум остановок',copyWalk:'Скопировать маршрут',copiedWalk:'Маршрут скопирован. Его можно отправить в любой чат.',copyFailed:'Не удалось скопировать. Используй ссылку или GPX.',snapped:'Пешеходный маршрут начинается примерно в {m} м от выбранной точки. Найди безопасный путь к началу: соединяющий участок не предполагается.'}};
const VARIANTS_TEXT={en:{routeOptions:'Choose your walk',recommended:'Top match',variant:'Alternative',onlyVariant:'Only one distinct walk fits these settings.',routeOptionsHint:'Compare different places, distances and durations. Select a walk to see its map and itinerary.',km:'km'},ru:{routeOptions:'Выбери прогулку',recommended:'Лучший вариант',variant:'Альтернатива',onlyVariant:'Только одна отличающаяся прогулка подходит под эти настройки.',routeOptionsHint:'Сравни разные места, расстояния и длительность. Выбери маршрут, чтобы увидеть карту и план.',km:'км'}};
const WORLD_TEXT={en:{worldSearch:'Find any city in the world',worldCountry:'Country or territory',worldProvider:'Public map data provider',worldCoordinates:'Or enter latitude, longitude (e.g. 64.146, -21.942)',worldCoordLoad:'Load this map area',mapCenterLoad:'Load area at map centre',liveCacheHint:'Up to 4 recently loaded areas are cached automatically. Map labels may need a connection; walking paths and routes are local.',worldCity:'City / locality',worldLoading:'Loading geographic catalog…',worldUnavailable:'This place is not available in the static edition. The self-hosted edition can prepare new city data on demand.',worldLive:'Worldwide search · walking data loads for the selected city only.',worldStatic:'Worldwide directory · load the selected city centre from the selected open map source. Only the selected city area is requested; route calculations stay on your device.',worldReady:'Walking data available',worldPrepare:'Prepare real walking data',worldNotReady:'Load city map',worldPreparing:'Preparing the city’s actual walking network… This can take a minute or two; larger areas may be unavailable.',worldFailed:'Map data could not be loaded (source busy, offline or insufficient coverage). Try again later; existing maps are still available.',worldEmpty:'No matching locations',worldBusy:'This city is being prepared; try again shortly.'},ru:{worldSearch:'Найти любой город мира',worldCountry:'Страна или территория',worldProvider:'Источник открытых данных карты',worldCoordinates:'Или введи широту, долготу (например 64.146, -21.942)',worldCoordLoad:'Загрузить эту область',mapCenterLoad:'Загрузить область в центре карты',liveCacheHint:'До 4 последних областей сохраняются автоматически. Для подписей карты может понадобиться интернет; пути и расчёт локальны.',worldCity:'Город / населённый пункт',worldLoading:'Загружаем каталог городов…',worldUnavailable:'Этого места пока нет в статической версии. Серверная версия подготавливает данные новых городов по запросу.',worldLive:'Поиск по миру · пешеходные данные загружаются только для выбранного города.',worldStatic:'Весь мир · данные выбранного центра загружаются у выбранного открытого источника. Запрашивается только область города; расчёт остаётся на устройстве.',worldReady:'Данные прогулок доступны',worldPrepare:'Подготовить реальные пешеходные пути',worldNotReady:'Загрузить карту города',worldPreparing:'Готовим реальные пешеходные пути города… Это может занять одну-две минуты.',worldFailed:'Не удалось загрузить данные карты (источник занят, нет связи или данных). Попробуй позже; предыдущие карты доступны.',worldEmpty:'Подходящих мест нет',worldBusy:'Данные города уже готовятся; попробуй чуть позже.'}};
const t=k=>DICT[lang][k]??STATIC_TEXT[lang][k]??OFFLINE_TEXT[lang][k]??EXTRAS[lang][k]??VARIANTS_TEXT[lang][k]??WORLD_TEXT[lang][k]??k;
let offlineReady=false,offlineBusy=false,installPrompt=null,offlineGeneration=0,citySwitching=false;
function currentCity(){return config?.cities?.find(c=>c.id===config.city)}
function cityLabel(c){return lang==='ru'?c.name_ru:c.name}
function mb(bytes){return Number.isFinite(bytes)?(bytes/1048576).toFixed(1)+' MiB':''}
window.addEventListener('beforeinstallprompt',e=>{if(STATIC){e.preventDefault();installPrompt=e;updateOffline()}});
window.addEventListener('appinstalled',()=>{installPrompt=null;updateOffline()});
window.addEventListener('online',()=>updateOffline());window.addEventListener('offline',()=>updateOffline());
async function updateOffline(){
 if(!STATIC||!offlineReady||!currentCity()||offlineBusy)return;
 const gen=++offlineGeneration,city=currentCity(),ready=await offline.isReady(city);
 if(gen!==offlineGeneration||city.id!==currentCity()?.id||offlineBusy)return;
 const panel=$('offlinePanel');panel.hidden=false;$('offlineState').textContent=t(ready?'offlineReady':'offlineNotReady');
 const toggle=$('offlineToggle');toggle.hidden=Boolean(city.live);toggle.textContent=t(ready?'offlineRemove':'offlineSave');toggle.dataset.ready=String(ready);toggle.disabled=!ready&&!navigator.onLine;
 const bytes=ready?city.size+city.map_size:await offline.size(city).catch(()=>NaN);
 if(gen!==offlineGeneration||city.id!==currentCity()?.id||offlineBusy)return;
 $('offlineHint').textContent=(mb(bytes)?mb(bytes)+' · ':'')+t(city.live?'liveCacheHint':'offlineHint')+' '+t('offlineInstallHint');
 $('offlineClear').textContent=t('offlineClear');$('offlineClear').disabled=false;
 $('installBtn').textContent=t('install');$('installBtn').hidden=!installPrompt;
}
async function startOffline(){try{offlineReady=await offline.init();await updateOffline()}catch(e){console.warn('Offline setup:',e.message)}}
if(STATIC){
 $('mapCenterLoad').hidden=false;
 $('mapCenterLoad').onclick=async()=>{if(!mapLoaded||worldBusy||isPlanning||offlineBusy||citySwitching||!navigator.onLine)return;const p=map.getCenter().wrap();if(Math.abs(p.lat)>85)return;try{const {coordinateMeta}=await import('./live-city.js');const c=await staticAdapter.registerLive({...coordinateMeta(p.lat,p.lng),provider:$('worldProvider').value});if(!await switchCity(c.id,true))notify(t('worldFailed'),true)}catch{notify(t('worldFailed'),true)}};
 $('offlineToggle').onclick=async()=>{
  const city=currentCity();if(!city||offlineBusy||citySwitching)return;
  offlineBusy=true;++offlineGeneration;$('citySelect').disabled=true;$('citySearch').disabled=true;$('offlineToggle').disabled=true;$('offlineClear').disabled=true;
  try{if($('offlineToggle').dataset.ready==='true')await offline.remove(city);else await offline.download(city,phase=>{$('offlineState').textContent=t(({graph:'offlineGraph',map:'offlineMap',assets:'offlineAssets',ready:'offlineReady'})[phase]||'offlineWorking')})}
  catch(e){notify(t('offlineFailed'),true);console.warn('Offline download:',e.message)}
  finally{offlineBusy=false;$('citySelect').disabled=false;$('citySearch').disabled=false;await updateOffline()}
 };
 $('offlineClear').onclick=async()=>{if(offlineBusy||citySwitching||!confirm(t('offlineConfirm')))return;offlineBusy=true;++offlineGeneration;try{await offline.clear();notify(t('offlineCleared'))}catch{notify(t('error'),true)}finally{offlineBusy=false;await updateOffline()}};
 $('installBtn').onclick=async()=>{if(!installPrompt)return;const p=installPrompt;installPrompt=null;await p.prompt();await updateOffline()};
}
const ICONS={sights:'M4 20h16M6 17V9l6-5 6 5v8M10 17v-6h4v6',culture:'M3 9l9-5 9 5M5 10h14M6 18v-6m6 6v-6m6 6v-6M3 20h18',parks:'M12 20v-6m0 1-3-3-3 1 1-5 5-5 5 5 1 5-3-1-3 3',views:'M3 18l6-10 4 6 3-4 5 8H3ZM17 5a2 2 0 1 0 0 .1',coffee:'M5 9h12v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Zm12 1h2a2 2 0 0 1 0 4h-2M3 21h16M8 3v3m5-3v3',food:'M6 3v8m3-8v8M4 3v5a4 4 0 0 0 8 0V3M8 12v9m10-18c-2 2-3 5-3 9h3v9m0-18v9',shops:'M5 8h14l2 13H3L5 8ZM9 8V6a3 3 0 1 1 6 0v2',art:'M5 3h14v18H5zM8 16l3-4 2 2 3-4 1 6H8Zm2-8h.1'};
let config=null,map=null,mapLoaded=false,startPoint=null,excluded=[],route=null,routeOptions=[],selectedRoute=0,currentSettings=null,markers=[],pendingSearch=null,focusSearchTimer=null,searchRows=[],isPlanning=false,inputDirty=false;
const keys=Object.keys(ICONS);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function tr(){
 document.documentElement.lang=lang;
 document.querySelectorAll('[data-i]').forEach(x=>{const k=x.dataset.i;if(k==='headline')x.innerHTML=t(k);else x.textContent=t(k)});
 $('langBtn').textContent=lang==='ru'?'EN':'RU';$('search').placeholder=t('search');$('locate').title=t('locate');$('locate').setAttribute('aria-label',t('locate'));
 categoryChips();updateTime();coverage();renderCities();if($('worldPicker').open)renderWorld();updateOffline();if(startPoint)$('mapLocation').textContent=startPoint.name;if(route)renderRoute(route,false)
}
function durationFmt(m){const h=Math.floor(m/60),r=m%60;return h?(h+' '+t('hour')+(r?' '+r+' '+t('minute'):'')):m+' '+t('minute')}
function categoryChips(){const prior=[...document.querySelectorAll('#categories input:checked')].map(x=>x.value);const chosen=$('categories').children.length?prior:['sights','coffee','parks'];$('categories').replaceChildren();for(const id of keys){const lab=node('label','chip');const input=node('input');input.type='checkbox';input.value=id;input.checked=chosen.includes(id);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',ICONS[id]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.65');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);lab.append(input,svg,node('span','',t(id)));$('categories').append(lab)}}
function updateTime(){const m=Number($('duration').value);$('timeOutput').value=durationFmt(m);document.querySelectorAll('[data-time]').forEach(x=>x.classList.toggle('active',Number(x.dataset.time)===m))}
function coverage(){if(!config)return;const elm=$('coverage');if(config.catalog){elm.classList.remove('warn');elm.textContent=t('coverage')+': '+(lang==='ru'&&config.catalog.coverage_ru?config.catalog.coverage_ru:config.catalog.coverage)+' · '+Number(config.catalog.places).toLocaleString(lang)+' '+t('places')+(STATIC&&config.pack_size?' · '+(config.pack_size/1048576).toFixed(1)+' MB '+t('pack'):'')+(config.live_map?' · '+config.catalog.source:'')}else{elm.textContent=t('catalogMissing');elm.classList.add('warn')}}
let toastTimer;
function notify(msg,error=false){clearTimeout(toastTimer);const toast=$('toast');toast.textContent=msg;toast.classList.toggle('error',error);toast.hidden=false;toastTimer=setTimeout(()=>toast.hidden=true,5500)}
async function api(url,options={}){if(STATIC)return staticAdapter.staticRequest(url,options);const res=await fetch(url,{...options,headers:{'Accept':'application/json',...(options.headers||{})},credentials:'same-origin'});let d;try{d=await res.json()}catch{throw new Error('error')}if(!res.ok){const e=new Error(typeof d.detail==='string'?d.detail:'error');e.status=res.status;throw e}return d}
function mapNote(msg){$('mapNote').textContent=msg;$('mapNote').hidden=false}
async function initMap(){
 const generation=++mapGeneration;
 try{
  const [ml,tiles,styleModule]=await Promise.all([import('maplibre-gl'),import('pmtiles'),import('@protomaps/basemaps')]);
  maplibregl=ml;maplibregl.setWorkerUrl(workerUrl);const {Protocol,PMTiles}=tiles;const {layers,namedFlavor}=styleModule;
  if(!pmProtocol){pmProtocol=new Protocol();maplibregl.addProtocol('pmtiles',pmProtocol.tile)}const protocol=pmProtocol;
  const live=config?.live_map;let base=Boolean(config?.map_ready&&!live),initialCenter=[12,30],initialZoom=2;
  const archiveUrl=config?.map_url||location.origin+'/maps/base.pmtiles',assets=config?.asset_base||location.origin+'/maps/assets/';
  if(base){
   try{
    let archive=new PMTiles(archiveUrl);let header;
    try{header=await archive.getHeader()}catch(err){
     if(!STATIC)throw err;
     // Static hosts without byte-range support may serve a compact city archive as a whole file.
     const r=await fetch(archiveUrl,{credentials:'same-origin'});if(!r.ok||Number(r.headers.get('content-length')||0)>64000000)throw err;
     const bytes=await r.arrayBuffer();if(bytes.byteLength>64000000)throw Error('Map archive too large');
     archive=new PMTiles({getKey:()=>archiveUrl,getBytes:async(offset,length)=>({data:bytes.slice(offset,offset+length)})});header=await archive.getHeader();
    }
    protocol.add(archive);
    initialCenter=[header.centerLon,header.centerLat];
    const span=Math.max(header.maxLon-header.minLon,header.maxLat-header.minLat);
    initialZoom=span<3?10:span<35?5:Math.max(2,header.centerZoom);
   }catch(e){base=false;console.warn('Basemap header:',e?.message||String(e));mapNote(t('mapAssetError'))}
  }
  if(generation!==mapGeneration)return;
  const style=live?{version:8,glyphs:assets+'fonts/{fontstack}/{range}.pbf',sources:{local:{type:'geojson',data:live,attribution:'© OpenStreetMap contributors · Overture Maps Foundation / Overpass'}},layers:[{id:'background',type:'background',paint:{'background-color':'#eeeee5'}},{id:'roads-outline',type:'line',source:'local',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#ced0c5','line-width':['interpolate',['linear'],['zoom'],11,1,16,5,19,10]}},{id:'roads',type:'line',source:'local',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#fffdf7','line-width':['interpolate',['linear'],['zoom'],11,.5,16,3,19,8]}},{id:'places',type:'circle',source:'local',filter:['==',['geometry-type'],'Point'],minzoom:13,paint:{'circle-color':'#a47b58','circle-radius':['interpolate',['linear'],['zoom'],13,2,17,4],'circle-opacity':.8}},{id:'labels',type:'symbol',source:'local',filter:['==',['geometry-type'],'Point'],minzoom:15,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':11,'text-offset':[0,1.1],'text-anchor':'top'},paint:{'text-color':'#65594a','text-halo-color':'#fffdf7','text-halo-width':1}}]}:base?{version:8,glyphs:assets+'fonts/{fontstack}/{range}.pbf',sprite:assets+'sprites/v4/light',sources:{protomaps:{type:'vector',url:'pmtiles://'+archiveUrl,attribution:'© OpenStreetMap contributors · Protomaps'}},layers:layers('protomaps',namedFlavor('light'),{lang:lang==='ru'?'ru':'en'})}:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e7ebdf'}}]};
  map=new maplibregl.Map({container:'map',style,center:startPoint?[startPoint.lon,startPoint.lat]:initialCenter,zoom:startPoint?13:initialZoom,attributionControl:false,minZoom:1,maxZoom:19});
  map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');map.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-left');
  const ready=()=>{if(mapLoaded)return;mapLoaded=true;$('mapEmpty').hidden=true;if(route)showRoute(route);else if(startPoint){showStart();fitRoute(null)}};
  map.once('style.load',ready);map.once('load',ready);
  map.on('idle',()=>{
   if((base||live)&&map.isSourceLoaded(live?'local':'protomaps')&&map.queryRenderedFeatures().some(f=>f.source===(live?'local':'protomaps'))){
    $('map').dataset.basemapRendered='true';$('mapNote').hidden=true;
   }
  });
  map.on('error',e=>{console.warn('Map rendering:',e?.error?.message||String(e?.error||e));if(config?.map_ready&&!live)mapNote(t('mapAssetError'))});
  map.on('click',e=>{if(isPlanning)return;setStart({lat:e.lngLat.lat,lon:e.lngLat.wrap().lng,name:t('place')},false)});
  if(!base&&!live)mapNote(t('mapMissing'));
 }catch{map=null;mapNote(t('mapUnsupported'));$('mapEmpty').hidden=false}
}
function setStart(p,move=true){
 if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>85||Math.abs(p.lon)>180)return;
 if(STATIC&&config?.bounds){const [w,s,e,n]=config.bounds;if(p.lat<s||p.lat>n||p.lon<w||p.lon>e){notify(t('outside'),true);return;}}
 const moved=!startPoint||startPoint.lat!==p.lat||startPoint.lon!==p.lon;
 startPoint={lat:p.lat,lon:p.lon,name:String(p.name||t('place')).slice(0,200)};inputDirty=false;
 if(moved){excluded=[];route=null;routeOptions=[];selectedRoute=0;$('results').hidden=true;clearMap()}
 $('search').value=startPoint.name;$('mapLocation').textContent=startPoint.name;
 $('startHint').textContent=startPoint.lat.toFixed(5)+', '+startPoint.lon.toFixed(5);
 closeSearch();
 if(map){if(move)map.flyTo({center:[p.lon,p.lat],zoom:14,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:700});if(mapLoaded)showStart()}
}
function showStart(){if(!mapLoaded||!startPoint)return;for(const m of markers)m.remove();markers=[];const el=node('div','marker start','•');markers.push(new maplibregl.Marker({element:el}).setLngLat([startPoint.lon,startPoint.lat]).addTo(map))}
function clearMap(){if(!mapLoaded)return;for(const m of markers)m.remove();markers=[];if(map.getLayer('walking-line'))map.removeLayer('walking-line');if(map.getLayer('walking-halo'))map.removeLayer('walking-halo');if(map.getSource('walking'))map.removeSource('walking')}
function showRoute(r){if(!mapLoaded)return;clearMap();const feature={type:'Feature',properties:{},geometry:{type:'LineString',coordinates:r.geometry}};map.addSource('walking',{type:'geojson',data:feature});map.addLayer({id:'walking-halo',type:'line',source:'walking',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fffdf7','line-width':9,'line-opacity':.95}});map.addLayer({id:'walking-line',type:'line',source:'walking',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#b96540','line-width':5}});const start=node('div','marker start','S');markers.push(new maplibregl.Marker({element:start}).setLngLat([r.start.lon,r.start.lat]).addTo(map));r.stops.forEach((s,i)=>{const e=node('button','marker',String(i+1));e.type='button';e.title=s.name;e.setAttribute('aria-label',s.name);e.addEventListener('click',ev=>{ev.stopPropagation();$('stop-'+i)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})});markers.push(new maplibregl.Marker({element:e}).setLngLat([s.lon,s.lat]).addTo(map))});fitRoute(r)}
function fitRoute(r=route){if(!mapLoaded)return;if(r&&r.geometry.length){const bounds=new maplibregl.LngLatBounds();for(const p of r.geometry)bounds.extend(p);map.fitBounds(bounds,{padding:84,maxZoom:16,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:700})}else if(startPoint)map.flyTo({center:[startPoint.lon,startPoint.lat],zoom:14})}
function closeSearch(){$('suggestions').hidden=true;$('search').setAttribute('aria-expanded','false');searchRows=[]}
function showSearch(rows){const pane=$('suggestions');pane.replaceChildren();if(!rows.length){pane.append(node('p','hint',t('noResults')))}else rows.forEach(r=>{const b=node('button','');b.type='button';const l=node('span','',r.name+(r.detail?' · '+r.detail:''));b.append(l,node('small','',t(r.category)));b.onclick=()=>setStart(r);pane.append(b)});pane.hidden=false;$('search').setAttribute('aria-expanded','true')}
$('search').addEventListener('input',()=>{const q=$('search').value.trim();inputDirty=q!==startPoint?.name;clearTimeout(focusSearchTimer);pendingSearch?.abort();if(q.length<2){closeSearch();return}focusSearchTimer=setTimeout(async()=>{const controller=new AbortController();pendingSearch=controller;try{const params=new URLSearchParams({q,lang});if(startPoint){params.set('lat',startPoint.lat);params.set('lon',startPoint.lon)}const rows=await api('/api/search?'+params,{signal:controller.signal});if(!controller.signal.aborted){searchRows=rows;showSearch(rows)}}catch(e){if(e.name!=='AbortError'){closeSearch();notify(e.status===503?t('catalogMissing'):t('error'),true)}}},270)});
$('search').addEventListener('keydown',e=>{if(e.key==='Escape'){closeSearch()}else if(e.key==='ArrowDown'&&!$('suggestions').hidden){e.preventDefault();$('suggestions').querySelector('button')?.focus()}else if(e.key==='Enter'&&searchRows.length){e.preventDefault();setStart(searchRows[0])}});
document.addEventListener('click',e=>{if(!e.target.closest('.search-wrap'))closeSearch()});
$('locate').onclick=()=>{if(!navigator.geolocation){notify(t('gpsError'),true);return}navigator.geolocation.getCurrentPosition(async p=>{
 const lat=p.coords.latitude,lon=p.coords.longitude;
 if(STATIC){const cities=config?.cities||[];const inside=c=>{const[w,s,e,n]=c.bounds;return lon>=w&&lon<=e&&lat>=s&&lat<=n};
  const city=(currentCity()&&inside(currentCity())?currentCity():cities.find(inside));
  if(!city){notify(t('cityNotAvailable'),true);return}
  if(city.id!==config.city&&!await switchCity(city.id,false))return;
 }
 setStart({lat,lon,name:t('place')})
 },()=>notify(t('gpsError'),true),{timeout:8000,maximumAge:60000})};
$('fitBtn').onclick=()=>fitRoute();
$('duration').oninput=updateTime;document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{$('duration').value=b.dataset.time;updateTime()});
$('langBtn').onclick=()=>{lang=lang==='ru'?'en':'ru';try{localStorage.setItem('wayloom-lang',lang)}catch{}tr()};
function localDate(){
 let d=new Date();
 try{const tz=currentCity()?.timezone;if(tz){
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(d);
   const val=k=>Number(parts.find(p=>p.type===k).value);d=new Date(Date.UTC(val('year'),val('month')-1,val('day'),val('hour')))
  }else d=new Date(d.getTime()-d.getTimezoneOffset()*60000)
 }catch{d=new Date(d.getTime()-d.getTimezoneOffset()*60000)}
 d.setUTCMinutes(0,0,0);const h=d.getUTCHours();if(h>=17){d.setUTCDate(d.getUTCDate()+1);d.setUTCHours(10)}else if(h<9)d.setUTCHours(10);else d.setUTCHours(h+1);
 return d.toISOString().slice(0,16);
}
$('departure').value=localDate();
function settings(){return {lat:startPoint?.lat,lon:startPoint?.lon,minutes:Number($('duration').value),start:$('departure').value,categories:[...document.querySelectorAll('#categories input:checked')].map(x=>x.value),round_trip:$('loop').checked,free_only:$('freeOnly').checked,accessible:$('accessible').checked,pace:$('pace').value,max_stops:Number($('maxStops').value),excluded:[...excluded],lang,...(STATIC&&config?.city?{city:config.city}:{})}}
function setBusy(on){isPlanning=on;$('buildBtn').disabled=on;$('buildBtn').setAttribute('aria-busy',String(on));$('buildBtn').querySelector('span').textContent=t(on?'planning':'build')}
async function build(){if(isPlanning)return;if(!startPoint||inputDirty){notify(t('startRequired'),true);$('search').focus();return}const s=settings();if(!s.categories.length){notify(t('categoriesRequired'),true);return}if(!s.start)return;setBusy(true);try{const r=await api('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(s)});currentSettings={...s,name:startPoint.name};const {alternatives,...primary}=r;routeOptions=[primary,...(Array.isArray(alternatives)?alternatives:[])];selectedRoute=0;route=primary;renderRoute(route,true)}catch(e){notify(t(e.message==='outside'?'outside':e.status===404||e.status===422?'noRoute':e.status===503?'routeUnavailable':e.status===429?'busy':'error'),true)}finally{setBusy(false)}}
$('form').onsubmit=e=>{e.preventDefault();build()};
function clock(x){return (x||'').slice(11,16)}
function renderVariants(){
 const panel=$('routeOptions'),list=$('routeChoices');list.replaceChildren();
 if(!routeOptions.length){panel.hidden=true;return}
 panel.hidden=false;$('routeOptionsTitle').textContent=t('routeOptions');
 $('routeOptionsHint').textContent=t(routeOptions.length===1?'onlyVariant':'routeOptionsHint');
 for(const [i,r] of routeOptions.entries()){
  const b=node('button','route-choice');b.type='button';b.setAttribute('aria-pressed',String(i===selectedRoute));
  b.append(node('span','route-choice-label',i===0?t('recommended'):t('variant')+' '+i),node('strong','',durationFmt(r.total_minutes)+' · '+r.distance_km.toLocaleString(lang)+' '+t('km')));
  b.append(node('span','route-choice-places',r.stops.map(s=>s.name).slice(0,3).join(' · ')+(r.stops.length>3?' …':'')));
  b.onclick=()=>{if(isPlanning)return;selectedRoute=i;route=r;renderRoute(route,false);list.children[i]?.focus({preventScroll:true})};
  list.append(b)
 }
}
function renderRoute(r,scroll){
 renderVariants();
 $('results').hidden=false;$('routeTitle').textContent=(currentSettings?.name||startPoint?.name)?t('routeNew')+' '+(currentSettings?.name||startPoint?.name):t('routeTitle');
 $('metrics').replaceChildren();for(const [v,k] of [[r.distance_km.toLocaleString(lang)+' km','distance'],[durationFmt(r.walk_minutes),'walking'],[durationFmt(r.total_minutes),'total'],[r.stops.length,'stops']]){const e=node('div','metric');e.append(node('strong','',v),node('small','',t(k)));$('metrics').append(e)}
 const list=$('itinerary');list.replaceChildren();r.stops.forEach((s,i)=>{const stop=node('article','stop');stop.id='stop-'+i;stop.style.animationDelay=Math.min(i*45,300)+'ms';const head=node('div','stop-head');head.append(node('div','stop-num',String(i+1)),node('span','stop-time',clock(s.arrival)),node('span','tag',t('walk')+' '+durationFmt(s.walk_minutes)));stop.append(head,node('h3','',s.name),node('span','tag',t(s.category)+' · '+t('stay')+' '+durationFmt(s.stay)));if(s.detail)stop.append(node('p','',s.detail));const meta=node('div','meta');meta.append(node('span',s.hours_status==='open'?'state-known':'state-unknown',t(s.hours_status==='open'?'open':'unknown')),node('span','tag',t(s.fee==='no'?'free':s.fee==='yes'?'paid':'feeUnknown')));if(s.hours)meta.title=s.hours;stop.append(meta);const actions=node('div','stop-actions');const mb=node('button','',t('showMap'));mb.onclick=()=>{if(map&&mapLoaded){$('map').scrollIntoView({block:'center'});map.flyTo({center:[s.lon,s.lat],zoom:16})}};const id=s.id;if(/^[nwr]\d+$/.test(id)){const a=node('a','',t('osm'));a.href='https://www.openstreetmap.org/'+({n:'node',w:'way',r:'relation'}[id[0]])+'/'+id.slice(1);a.rel='noopener noreferrer';a.target='_blank';actions.append(a)}actions.append(mb);const skip=node('button','',t('remove'));skip.onclick=()=>{if(!isPlanning){excluded.push(s.id);build()}};actions.append(skip);stop.append(actions);list.append(stop)});
 if(r.round_trip){const end=node('article','stop');end.append(node('div','stop-time',clock(r.end)),node('h3','',t('return')),node('p','',t('walk')+' '+durationFmt(r.return_minutes)));list.append(end)}
 if(STATIC)document.querySelector('.result-note').textContent=t('resultNote')+' '+t('staticNote')+(r.snap_distance_m>10?' '+t('snapped').replace('{m}',r.snap_distance_m):'');showRoute(r);if(scroll)$('results').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
function validPrefs(x){return x&&Number.isFinite(x.lat)&&Math.abs(x.lat)<=85&&Number.isFinite(x.lon)&&Math.abs(x.lon)<=180&&Number.isInteger(x.minutes)&&x.minutes>=30&&x.minutes<=480&&Array.isArray(x.categories)&&x.categories.length>0&&x.categories.every(c=>keys.includes(c))&&typeof x.name==='string'&&x.name.length<=200}
function applyPrefs(p){if(!validPrefs(p)||(STATIC&&p.city&&config?.city&&p.city!==config.city))return false;if(STATIC&&config?.bounds){const[w,s,e,n]=config.bounds;if(p.lat<s||p.lat>n||p.lon<w||p.lon>e)return false;}setStart(p);$('duration').value=p.minutes;updateTime();if(typeof p.start==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(p.start))$('departure').value=p.start;document.querySelectorAll('#categories input').forEach(x=>x.checked=p.categories.includes(x.value));$('loop').checked=p.round_trip===true;$('freeOnly').checked=p.free_only===true;$('accessible').checked=p.accessible===true;$('pace').value=['relaxed','normal','brisk'].includes(p.pace)?p.pace:'normal';$('maxStops').value=Number.isInteger(p.max_stops)&&p.max_stops>=1&&p.max_stops<=9?p.max_stops:7;excluded=Array.isArray(p.excluded)?p.excluded.filter(x=>typeof x==='string'&&/^(?:[nwr]\d+|o[0-9a-f-]{36})$/.test(x)).slice(0,30):[];return true}
function saved(){try{return JSON.parse(localStorage.getItem('wayloom-walks-v1')||'[]').filter(x=>validPrefs(x.settings)&&x.route&&Array.isArray(x.route.stops)&&Array.isArray(x.route.geometry)).slice(0,10)}catch{return []}}
$('saveRoute').onclick=()=>{if(!route||!currentSettings)return;try{const all=saved();all.unshift({id:Date.now(),settings:currentSettings,route});localStorage.setItem('wayloom-walks-v1',JSON.stringify(all.slice(0,10)));notify(t('savedOk'))}catch{notify(t('savedError'),true)}};
function showSaved(){const el=$('savedList');el.replaceChildren();const walks=saved();if(!walks.length)el.append(node('p','hint',t('emptySaved')));walks.forEach(w=>{const row=node('div','saved-item');row.append(node('strong','',w.settings.name+' · '+durationFmt(w.route.total_minutes)));const open=node('button','outline',t('load'));open.onclick=async()=>{if(STATIC&&w.settings.city&&w.settings.city!==config.city)await switchCity(w.settings.city,false);if(applyPrefs(w.settings)){currentSettings=w.settings;route=w.route;routeOptions=[];selectedRoute=0;renderRoute(route,true);$('savedDialog').close()}};const remove=node('button','outline',t('delete'));remove.onclick=()=>{try{localStorage.setItem('wayloom-walks-v1',JSON.stringify(walks.filter(x=>x.id!==w.id)));showSaved()}catch{notify(t('savedError'),true)}};row.append(open,remove);el.append(row)})}
$('savedBtn').onclick=()=>{showSaved();$('savedDialog').showModal()};$('closeSaved').onclick=()=>$('savedDialog').close();
$('copyWalk').onclick=async()=>{
 if(!route||!currentSettings)return;
 const title=t('routeNew')+' '+currentSettings.name;
 const lines=[title,route.distance_km.toLocaleString(lang)+' km · '+durationFmt(route.total_minutes),''];
 route.stops.forEach((s,i)=>lines.push((i+1)+'. '+clock(s.arrival)+' — '+s.name+' ('+t('stay')+' '+durationFmt(s.stay)+')'));
 if(route.round_trip)lines.push(clock(route.end)+' — '+t('return'));
 lines.push('',t('resultNote'),'Wayloom · OpenStreetMap');
 try{await navigator.clipboard.writeText(lines.join('\n'));notify(t('copiedWalk'))}catch{notify(t('copyFailed'),true)}
};
$('shareRoute').onclick=async()=>{if(!currentSettings)return;const url=new URL(location.href);url.hash='p='+encodeURIComponent(JSON.stringify(currentSettings));try{await navigator.clipboard.writeText(url.href);notify(t('shared'))}catch{history.replaceState(null,'',url.href);notify(t('shareError'))}};
function escXml(s){return String(s).replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[x]))}
$('exportRoute').onclick=()=>{if(!route)return;const pts=route.geometry.map(([lon,lat])=>'<trkpt lat="'+lat+'" lon="'+lon+'"/>').join('');const way=route.stops.map(s=>'<wpt lat="'+s.lat+'" lon="'+s.lon+'"><name>'+escXml(s.name)+'</name></wpt>').join('');const text='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Wayloom" xmlns="http://www.topografix.com/GPX/1/1">'+way+'<trk><name>'+escXml(currentSettings?.name||'Wayloom walk')+'</name><trkseg>'+pts+'</trkseg></trk></gpx>';const url=URL.createObjectURL(new Blob([text],{type:'application/gpx+xml'}));const a=node('a');a.href=url;a.download='wayloom-walk.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);notify(t('exported'))};
$('printRoute').onclick=()=>window.print();
let initialPrefs=null;
try{if(location.hash.startsWith('#p=')&&location.hash.length<10000)initialPrefs=JSON.parse(decodeURIComponent(location.hash.slice(3)))}catch{}
function renderCities(){
 if(!STATIC)return;
 const picker=$('cityPicker'),select=$('citySelect'),search=$('citySearch');picker.hidden=false;$('cityLabel').textContent=t('chooseCity');search.placeholder=t('filterCities');search.setAttribute('aria-label',t('filterCities'));
 if(!config?.cities)return;
 const q=search.value.trim(),normalize=x=>String(x||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
 const cities=config.cities.filter(c=>c.id===config.city||normalize([c.name,c.name_ru,c.country,c.country_ru,c.id].join(' ')).includes(normalize(q)));
 $('cityHint').textContent=config.cities.length+' '+t('allCities')+' · '+t('cityHint');
 select.replaceChildren();for(const c of cities){const country=lang==='ru'?c.country_ru:c.country;const o=node('option','',cityLabel(c)+(country?' — '+country:''));o.value=c.id;o.selected=c.id===config.city;select.append(o)}
 if(cities.length===1&&q&&config.cities.length>1)$('cityHint').textContent=t('noCityMatch')+' · '+t('cityHint');
 document.querySelector('[for="departure"]').textContent=currentCity()?.timezone?t('localDeparture')+' · '+currentCity().timezone:t('departure');
}
function chooseCityCentre(){const city=currentCity();if(city?.center)setStart({lat:city.center[0],lon:city.center[1],name:cityLabel(city)})}
async function switchCity(id,chooseStart=true){
 if(!STATIC||isPlanning||offlineBusy||citySwitching)return false;
 if(offlineReady&&!navigator.onLine){const city=config?.cities?.find(c=>c.id===id);if(!city||!await offline.isReady(city)){notify(t('cityUnavailable'),true);renderCities();return false}}
 citySwitching=true;++offlineGeneration;$('citySelect').disabled=true;$('citySearch').disabled=true;$('buildBtn').disabled=true;$('coverage').textContent=t('packLoading');
 clearTimeout(focusSearchTimer);pendingSearch?.abort();closeSearch();
 try{
  const fresh=await staticAdapter.loadCity(id);++mapGeneration;clearMap();if(map)map.remove();if(pmProtocol&&maplibregl){maplibregl.removeProtocol('pmtiles');pmProtocol=null}map=null;mapLoaded=false;startPoint=null;inputDirty=false;route=null;routeOptions=[];selectedRoute=0;currentSettings=null;excluded=[];
  $('results').hidden=true;$('search').value='';$('startHint').textContent=t('startHint');$('mapLocation').textContent=t('mapPick');$('mapNote').hidden=true;delete $('map').dataset.basemapRendered;
  config=fresh;$('citySearch').value='';$('departure').value=localDate();try{localStorage.setItem('wayloom-city',config.city)}catch{}
  coverage();renderCities();if(chooseStart)chooseCityCentre();await initMap();return true;
 }catch(e){notify(t('packUnavailable'),true);coverage();renderCities();return false}finally{citySwitching=false;$('citySelect').disabled=false;$('citySearch').disabled=false;$('buildBtn').disabled=false;updateOffline()}
}
$('citySelect').onchange=()=>switchCity($('citySelect').value,true);
$('citySearch').oninput=renderCities;
$('citySearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const options=[...$('citySelect').options].filter(o=>o.value!==config?.city);if(options.length===1)switchCity(options[0].value,true)}};
let worldModule,worldData,worldOnline=false,worldRows=[],worldSerial=0,worldBusy=false;
function worldStatus(key){$('worldInfo').textContent=t(key)+((key==='worldStatic'||key==='worldLive')&&worldData?' · '+worldData.count.toLocaleString(lang)+' '+t('places'):'')}
function countryLabel(row){try{return new Intl.DisplayNames([lang],{type:'region'}).of(row[0])||row[1]}catch{return row[1]}}
function insidePack(c,row){const[w,s,e,n]=c.bounds;return row[4]>=s&&row[4]<=n&&row[5]>=w&&row[5]<=e}
function worldCityInPack(row){
 const cities=config?.cities||[];
 const direct=cities.find(c=>insidePack(c,row)&&(!c.live||c.places>0));if(direct)return direct;
 const country=worldData?.countries.find(c=>c[0]===$('worldCountry').value)?.[1],norm=worldModule.norm;
 return cities.find(c=>!c.live&&norm(c.country)===norm(country)&&row.slice(1,4).some(n=>norm(n)===norm(c.name.replace(/ centre$/i,''))||norm(n)===norm(c.name_ru.replace(/, центр$/i,''))));
}
async function renderWorld(){
 if(!STATIC||!$('worldPicker').open||worldBusy)return;
 const serial=++worldSerial;worldStatus('worldLoading');
 try{
  worldModule??=await import('./world-catalog.js');worldData??=await worldModule.worldIndex();worldOnline=await worldModule.worldEnabled();$('worldProvider').hidden=worldOnline;document.querySelector('[for="worldProvider"]').hidden=worldOnline;
  if(serial!==worldSerial)return;
  const sel=$('worldCountry'),prev=sel.value|| (lang==='ru'?'RU':'US');
  const countries=worldData.countries.slice().sort((a,b)=>countryLabel(a).localeCompare(countryLabel(b),lang));
  sel.replaceChildren();for(const c of countries){const opt=node('option','',countryLabel(c)+' · '+c[2].toLocaleString(lang));opt.value=c[0];sel.append(opt)}sel.value=countries.some(c=>c[0]===prev)?prev:countries[0]?.[0];
  $('worldQuery').placeholder=t('filterCities');$('worldCoordinateHint').hidden=worldOnline;
  const rows=await worldModule.countryCities(sel.value);if(serial!==worldSerial)return;worldRows=rows;
  worldStatus(worldOnline?'worldLive':'worldStatic');renderWorldRows();
 }catch{if(serial===worldSerial)worldStatus('worldFailed')}
}
function renderWorldRows(){
 if(!worldModule||worldBusy)return;
 const pane=$('worldResults');pane.replaceChildren();
 const raw=$('worldQuery').value.trim(),coords=!worldOnline&&raw.match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/);
 if(coords&&Math.abs(Number(coords[1]))<=85&&Math.abs(Number(coords[2]))<=180){
  const b=node('button','world-result');b.type='button';b.disabled=!navigator.onLine;b.append(node('strong','',t('worldCoordLoad')),node('small','',raw));
  b.onclick=async()=>{if(worldBusy||citySwitching||isPlanning||offlineBusy)return;
   worldBusy=true;worldStatus('worldPreparing');$('worldCountry').disabled=true;$('worldQuery').disabled=true;$('worldProvider').disabled=true;b.disabled=true;
   try{const {coordinateMeta}=await import('./live-city.js');const c=await staticAdapter.registerLive({...coordinateMeta(Number(coords[1]),Number(coords[2])),provider:$('worldProvider').value});if(!await switchCity(c.id,true))throw Error('load failed');worldStatus('worldStatic')}
   catch{worldStatus('worldFailed');notify(t('worldFailed'),true)}
   finally{worldBusy=false;$('worldCountry').disabled=false;$('worldQuery').disabled=false;$('worldProvider').disabled=false;renderWorldRows()}
  };pane.append(b);return;
 }
 const rows=worldModule.countrySearch(worldRows,raw);
 if(!rows.length){pane.append(node('p','hint',t('worldEmpty')));return}
 for(const row of rows){
  const local=worldCityInPack(row),label=lang==='ru'?row[3]:row[1],b=node('button','world-result');b.type='button';
  b.append(node('strong','',label),node('small','', (local?t('worldReady'):t(worldOnline?'worldPrepare':'worldNotReady'))+' · '+row[4].toFixed(3)+', '+row[5].toFixed(3)));
  b.disabled=!local&&!navigator.onLine;
  b.onclick=async()=>{
   if(worldBusy||citySwitching||isPlanning||offlineBusy)return;
   if(local){if(local.live&&local.id!==config.city)await staticAdapter.registerLive({...local,provider:$('worldProvider').value});if(local.id===config.city||await switchCity(local.id,false)){if(insidePack(local,row))setStart({lat:row[4],lon:row[5],name:label});else chooseCityCentre()}return}
   worldBusy=true;worldStatus('worldPreparing');$('citySelect').disabled=true;$('citySearch').disabled=true;$('worldCountry').disabled=true;$('worldQuery').disabled=true;$('worldProvider').disabled=true;pane.querySelectorAll('button').forEach(x=>x.disabled=true);$('buildBtn').disabled=true;
   try{const cc=$('worldCountry').value;let c;if(worldOnline){c=await worldModule.prepareWorldCity(cc,row[0]);staticAdapter.registerCity(c)}else{const {liveMeta}=await import('./live-city.js');c=await staticAdapter.registerLive({...liveMeta(cc,row,worldData.countries.find(x=>x[0]===cc)?.[1]),provider:$('worldProvider').value})}if(await switchCity(c.id,false))setStart({lat:row[4],lon:row[5],name:label});else throw Error('load failed');worldStatus(worldOnline?'worldLive':'worldStatic')}
   catch(e){worldStatus(e.status===429||e.status===503?'worldBusy':'worldFailed');notify(t('worldFailed'),true)}
   finally{worldBusy=false;$('citySelect').disabled=false;$('citySearch').disabled=false;$('worldCountry').disabled=false;$('worldQuery').disabled=false;$('worldProvider').disabled=false;$('buildBtn').disabled=false;renderWorldRows()}
  };pane.append(b)
 }
}
$('worldPicker').ontoggle=()=>{if($('worldPicker').open)renderWorld()};
$('worldCountry').onchange=()=>{$('worldQuery').value='';renderWorld()};
$('worldQuery').oninput=renderWorldRows;
document.querySelector('.brand').href=BASE;
tr();
try{
 if(STATIC){
  let preferred=initialPrefs?.city;try{preferred=preferred||localStorage.getItem('wayloom-city')}catch{}
  try{config=await staticAdapter.loadCity(preferred)}catch{config=await staticAdapter.loadCity(null);if(preferred)notify(t('packUnavailable'),true)}try{localStorage.setItem('wayloom-city',config.city)}catch{}$('departure').value=localDate();coverage();renderCities();if(!applyPrefs(initialPrefs))chooseCityCentre();startOffline();
 }
 else{config=await api('/api/config');coverage();if(initialPrefs)applyPrefs(initialPrefs)}
}catch{notify(t(STATIC?'packUnavailable':'error'),true);if(STATIC)try{config={city:null,cities:await staticAdapter.listCities(),map_ready:false};coverage();renderCities();startOffline()}catch{}}
initMap();
