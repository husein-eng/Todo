var C='todo-harian-20261225-0105';
var ASSETS=['./','index.html','manifest.webmanifest','icon-192.png','style.css?v=20261225-0105','adhan.js?v=20261225-0105','data-dzikir.js?v=20261225-0105','app.js?v=20261225-0105','icon-512.png','icon-maskable-512.png'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(C).then(function(c){return c.addAll(ASSETS);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k!==C;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  var r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return; // API GitHub tidak disentuh
  e.respondWith(caches.match(r,{ignoreSearch:r.mode==='navigate'}).then(function(hit){
    var net=fetch(r).then(function(res){
      if(res&&res.ok){var cp=res.clone();caches.open(C).then(function(c){c.put(r,cp);});}
      return res;
    }).catch(function(){return hit||caches.match('index.html');});
    return hit||net;
  }));
});
