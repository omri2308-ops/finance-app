// ===== Service Worker: מאפשר לאפליקציה לעבוד גם בלי אינטרנט =====
// כשמשנים קוד – מעלים את המספר (v1 → v2), כדי שהגרסה החדשה תיטען
const CACHE = 'finance-app-v4';

const FILES = [
  './',
  './index.html',
  './style.css',
  './calc.js',
  './script.js',
  './savings.js',
  './savings.css',
  './incomes.js',
  './incomes.css',
  './goals.js',
  './goals.css',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// התקנה: שומרים את כל הקבצים במכשיר
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
  self.skipWaiting();
});

// הפעלה: מוחקים גרסאות ישנות
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// כל בקשה: קודם מנסים מהאינטרנט (כדי לקבל עדכונים), ואם אין – מהמכשיר
// cache: 'no-cache' = תמיד לבדוק אם יש גרסה חדשה, בלי לחכות 10 דקות
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});