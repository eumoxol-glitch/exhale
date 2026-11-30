const V='exhale-v6';
const SHELL=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./fonts/hind-Regular.woff2','./fonts/hind-SemiBold.woff2','./fonts/hind-Bold.woff2','./themes/aero/theme.css','./themes/aero/theme.js','./img/day.webp','./img/day-soft.webp','./img/night.webp','./img/night-soft.webp'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!==V+'-fonts').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    // app files: serve from cache instantly, refresh in background
    e.respondWith(caches.open(V).then(async c=>{
      const hit=await c.match(req,{ignoreSearch:true})||(req.mode==='navigate'?await c.match('./index.html'):null);
      const net=fetch(req).then(r=>{if(r.ok)c.put(req,r.clone());return r}).catch(()=>null);
      return hit||(await net)||new Response('Offline',{status:503});
    }));
  }else if(/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith(caches.open(V+'-fonts').then(async c=>{
      const hit=await c.match(req);if(hit)return hit;
      try{const r=await fetch(req);c.put(req,r.clone());return r}catch(_){return new Response('',{status:503})}
    }));
  }
});

/* ---------- pop-out counter in the notification shade ----------
   The app writes the running session to IndexedDB ('session').
   Taps on "+1 puff" / "Undo" update the count here and queue the change ('queue');
   the app folds the queue into the session next time it runs. */
const TAG='exhale-session';
function bdb(){return new Promise((res,rej)=>{const r=indexedDB.open('exhale-bridge',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function getSession(){const db=await bdb();return new Promise(res=>{const g=db.transaction('kv').objectStore('kv').get('session');g.onsuccess=()=>res(g.result||null);g.onerror=()=>res(null)})}
async function bump(op){const db=await bdb();return new Promise(res=>{let out=null;const tx=db.transaction('kv','readwrite'),kv=tx.objectStore('kv'),g=kv.get('session');
  g.onsuccess=()=>{const s=g.result;if(!s||!s.on)return;const q=kv.get('queue');
    q.onsuccess=()=>{const queue=q.result||[];if(op==='undo'){if(s.n<=0){out=s;return}s.n--}else s.n++;
      queue.push({op,t:Date.now()});kv.put(queue,'queue');kv.put(s,'session');out=s}};
  tx.oncomplete=()=>res(out);tx.onerror=()=>res(null);tx.onabort=()=>res(null)})}
function show(s,alert){const over=s.n>=s.limP;
  const o={tag:TAG,body:s.n+' of '+s.limP+' puffs'+(over?'. Put it down somewhere out of reach.':'')+(s.prod?' · '+s.prod:''),
    icon:'icon-192.png',timestamp:s.t,requireInteraction:true,
    actions:[{action:'puff',title:'+1 puff'},{action:'undo',title:'Undo'}]};
  if(alert){o.renotify=true;o.vibrate=[200,120,200,120,400]}else{o.silent=true}
  return self.registration.showNotification(over?'That\'s a session':'Session · '+s.n+' puff'+(s.n===1?'':'s'),o)}
async function closeAll(){for(const n of await self.registration.getNotifications({tag:TAG}))n.close()}
async function tellApp(){for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))c.postMessage({type:'bridge'})}
self.addEventListener('notificationclick',e=>{
  const a=e.action;
  if(a==='puff'||a==='undo'){
    e.waitUntil(bump(a).then(async s=>{if(!s){e.notification.close();return}await show(s,a==='puff'&&s.n===s.limP);await tellApp()}));
    return}
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(x=>'focus' in x);return c?c.focus():self.clients.openWindow('./index.html')}));
});
self.addEventListener('message',e=>{const d=e.data||{};
  if(d.type==='notif-refresh')e.waitUntil(getSession().then(s=>s&&s.on?show(s,false):closeAll()));
  else if(d.type==='notif-close')e.waitUntil(closeAll());
});
