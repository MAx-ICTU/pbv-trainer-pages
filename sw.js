// Bump VERSION whenever a shell asset or data.json changes.
const VERSION='pbv-v1-20261210-6';
const CACHE=VERSION+'-'+self.registration.scope;
const FILES=['./','./index.html','./styles.css','./app.mjs','./core.mjs','./data.json','./manifest.webmanifest','./icons/icon.svg','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png','./icons/apple-touch-icon.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const suffix='-'+self.registration.scope;
  for(const key of await caches.keys())if(key!==CACHE&&key.startsWith('pbv-v')&&key.endsWith(suffix))await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(request.mode==='navigate'){
      const page=await cache.match('./index.html');
      // Static hosts may redirect index.html to /. A redirected cached Response
      // is invalid for a navigation's manual redirect mode. Rebuild that response.
      return page?new Response(page.body,{status:page.status,statusText:page.statusText,headers:page.headers}):fetch(request);
    }
    return (await cache.match(request))||fetch(request);
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='SKIP_WAITING')self.skipWaiting();
  if(event.data==='CHECK_CACHE')event.waitUntil((async()=>{const cache=await caches.open(CACHE);const checks=await Promise.all(FILES.map(path=>cache.match(path)));event.ports[0]?.postMessage(checks.every(Boolean));})());
});
