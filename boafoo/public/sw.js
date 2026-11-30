// Boafoɔ PWA worker. Cache only public static assets; never cache authenticated pages or API data.
const CACHE = 'boafoo-static-v2';
const STATIC = ['/offline.html','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(c => c.addAll(STATIC)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin) return;
 if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/dashboard')||url.pathname.startsWith('/bookings')||url.pathname.startsWith('/profile')||url.pathname.startsWith('/admin')) return;
 if(req.destination==='image'||req.destination==='style'||req.destination==='script'||req.destination==='font'){
   event.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));}return res;})));
 }
 if(req.mode==='navigate') event.respondWith(fetch(req).catch(()=>caches.match('/offline.html')));
});
self.addEventListener('push', event => {
 let d={};try{d=event.data.json();}catch(_){}
 event.waitUntil(self.registration.showNotification(d.title||'Boafoɔ',{body:d.body||'',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',tag:d.tag,data:{url:d.url||'/dashboard'}}));
});
self.addEventListener('notificationclick', event => {
 event.notification.close();const url=(event.notification.data&&event.notification.data.url)||'/dashboard';
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const c of list){if('focus'in c){c.navigate(url);return c.focus();}}return self.clients.openWindow(url);}));
});
