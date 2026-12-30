// 인터넷이 없어도 앱이 열리게 화면 파일만 기기에 둔다. 적은 내용은 Firestore가 따로 맡는다.
const CACHE = 'planner-files';
const PAGE = new URL('./', self.registration.scope).href;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const files = await (await fetch('./files.json', { cache: 'no-store' })).json();
    await cache.addAll([PAGE, ...files.map((f) => new URL(f, PAGE).href)]);
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(PAGE)) return;
  if (e.request.mode === 'navigate') return e.respondWith(page(e.request));
  if (url.pathname.includes('/assets/')) e.respondWith(asset(e.request));
});
/** 화면은 새것이 먼저. 3초 안에 안 오면 기기에 둔 것으로 연다. */
async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    // 브라우저가 10분 동안 기억하는 옛 화면을 쓰지 않고 늘 새것인지 물어본다
    const fresh = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(3000) });
    if (!fresh.ok) throw new Error(String(fresh.status));
    await cache.put(PAGE, fresh.clone());
    return fresh;
  } catch {
    return (await cache.match(PAGE)) ?? Response.error();
  }
}
/** 이름에 내용의 지문이 들어 있어 바뀌지 않는다 */
async function asset(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const fresh = await fetch(request);
  if (fresh.ok) await cache.put(request, fresh.clone());
  return fresh;
}

// 알림. Apps Script(server/alerts.gs)가 보낸 제목과 글을 그대로 보여 준다.
self.addEventListener('push', (e) => {
  let note = {};
  try { note = e.data.json().data ?? {}; } catch { /* 글이 없는 알림 */ }
  e.waitUntil(self.registration.showNotification(note.title || '오하반 메모', { body: note.body || '', icon: './icon-192.png', tag: note.title }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow(PAGE))));
});
