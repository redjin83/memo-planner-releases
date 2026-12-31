// 인터넷이 없어도 앱이 열리게 화면 파일만 기기에 둔다. 적은 내용은 Firestore가 따로 맡는다.
const CACHE = 'planner-files';
const PAGE = new URL('./', self.registration.scope).href;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const files = await (await fetch('./files.json', { cache: 'no-store' })).json();
    await cache.addAll([new Request(PAGE, { cache: 'no-cache' }), ...files.map((f) => new URL(f, PAGE).href)]);
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(PAGE)) return;
  if (e.request.mode === 'navigate') return e.respondWith(page(e.request));
  if (url.pathname.includes('/assets/')) e.respondWith(asset(e.request));
});
/** 기기에 둔 것으로 바로 연다. 새것인지는 화면이 뜬 뒤 main.ts가 물어본다. */
async function page(request) {
  const kept = await (await caches.open(CACHE)).match(PAGE);
  return kept ?? fetch(request).catch(() => Response.error());
}
self.addEventListener('message', (e) => {
  if (e.data === 'check') e.waitUntil(renew().then((changed) => { if (changed) e.source.postMessage('new'); }).catch(() => {}));
});
/** 새 화면이 있으면 딸린 파일까지 다 받은 뒤에 바꿔 둔다 */
async function renew() {
  const cache = await caches.open(CACHE);
  const fresh = await fetch(PAGE, { cache: 'no-cache' }), kept = await cache.match(PAGE);
  if (!fresh.ok) return false;
  if (kept && await kept.text() === await fresh.clone().text()) return false;
  const files = await (await fetch('./files.json', { cache: 'no-store' })).json();
  for (const f of files) { const url = new URL(f, PAGE).href; if (!await cache.match(url)) await cache.add(url); }
  await cache.put(PAGE, fresh);
  return true;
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
  e.waitUntil(self.registration.showNotification(note.title || '오하반 메모', { body: note.body || '', icon: './icon-192.png', tag: note.title || '오하반 메모', renotify: true }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow(PAGE))));
});
