/* In the Studio offline support. The app's files are kept together, one version at a time, so it
   opens with no connection. Saves are never stored here; they live in the browser's own storage. */
const CACHE = 'in-the-studio-0.11.2-draft-19f251a4de46';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'studio/studio.css', 'studio/00-studio-core.js', 'studio/01-studio-audio.js', 'studio/02-studio-save.js', 'studio/03-studio-ui.js',
  'studio/04-studio-kit.js', 'studio/05-studio-mixer.js', 'studio/06-studio-scene.js', 'studio/07-studio-trace.js', 'studio/10-jobs-patch.js', 'studio/11-jobs-live.js', 'studio/12-jobs-control.js',
  'studio/13-jobs-lab.js', 'studio/14-job-finale.js', 'studio/15-job-phase.js', 'studio/20-studio-extras.js',
  'studio/16-console8.js', 'studio/17-effects-bundle.js', 'studio/18-effects-rack.js', 'harness/harness.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('in-the-studio-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const saved = await c.match(e.request, { ignoreSearch: true });
    if (saved) return saved;
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (e.request.mode === 'navigate' && (await c.match('index.html'))) || Response.error();
    }
  }));
});
