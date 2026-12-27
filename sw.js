const CACHE='haizhou-3d-v1';
const PRECACHE=['./viewer/index.html','./viewer/styles.css','./viewer/app.js','./data/campus_layout.json','./data/trees_instances.json','./assets/campus_qingpu_refined.glb','./assets/real_trees_kit.glb'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PRECACHE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim());});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{
    if(res&&res.status===200){const cl=res.clone();caches.open(CACHE).then(c=>c.put(e.request,cl));}
    return res;
  })));
});
