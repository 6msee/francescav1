// Service Worker: แคชไฟล์ของแอป (network-first เพื่อให้ได้เวอร์ชันใหม่เสมอเมื่อออนไลน์)
// คำขอไป Supabase / Gemini (ต่างโดเมน) ไม่ถูกแคช
const CACHE = 'francesca-v10';
const FONTS = ['thai', 'latin'].flatMap((s) => [300, 400, 500, 600, 700].map((w) => `fonts/kanit-${s}-${w}-normal.woff2`));
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'calc.js', 'francesca.js', 'icons.js', 'fx.js', 'config.js',
  'vendor/supabase-2.120.0.js', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', ...FONTS];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r ?? caches.match('index.html'))),
  );
});
