const C="financas-v8";
const ASSETS=["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png","icon-180.png","icon.svg"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=="GET"||u.origin!==location.origin)return;
  e.respondWith(fetch(r,{cache:"no-cache"}).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r).then(m=>m||caches.match("index.html"))));
});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>l.length?l[0].focus():clients.openWindow("./")))});
self.addEventListener("push",e=>{
  let d={};try{d=e.data.json()}catch(_){d={body:e.data?e.data.text():""}}
  const nav=self.navigator,b=d.badge;
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title||"Meu Financeiro",{body:d.body||"",tag:d.tag,icon:"icon-192.png",badge:"icon-192.png"}),
    b!=null&&nav&&nav.setAppBadge?(b?nav.setAppBadge(b):nav.clearAppBadge()).catch(()=>{}):null]));
});
