const V='cts-v2';
const FILES=['./','index.html','app.js','parse.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png',
 'vendor/pdf.min.js','vendor/pdf.worker.min.js','vendor/tesseract.min.js','vendor/tesseract-worker.min.js',
 'vendor/tesseract-core-lstm.wasm.js','vendor/tesseract-core-simd-lstm.wasm.js','vendor/lang/eng.traineddata.gz'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
