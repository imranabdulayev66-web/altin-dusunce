/* Altın Düşünce — servis çalışanı: sayfa kabuğu çevrimdışı da açılsın.
   Piyasa verisi (Binance, alternative.me) hiçbir zaman önbelleğe alınmaz; sayfalar önce ağdan istenir. */
const V = 'ad-24';
const SHELL = ['./', 'index.html', 'grafik.html', 'piyasa.html', 'saatler.html', 'lab.html', 'ogren.html', 'hakkinda.html', 'manifest.webmanifest',
  'assets/css/site.css?v=24', 'assets/js/config.js?v=24', 'assets/js/i18n.js?v=24', 'assets/js/core.js?v=24',
  'assets/js/indicators.js?v=24', 'assets/js/chart.js?v=24', 'assets/js/chart-ui.js?v=24', 'assets/js/glossary.js?v=24', 'assets/js/alerts.js?v=24', 'assets/js/paper.js?v=24', 'assets/js/terminal.js?v=24',
  'assets/js/sessions.js?v=24', 'assets/js/hours.js?v=24',
  'assets/img/logo-shield.png', 'assets/img/wordmark-main.png', 'assets/img/favicon-64.png', 'assets/fonts/montserrat-latin.woff'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ad-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;                       // dış adresler (veri) doğrudan ağdan
  if (u.pathname.endsWith('/data/news.json')) return;              // haberler her zaman güncel
  const page = r.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/');
  if (page) {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});
