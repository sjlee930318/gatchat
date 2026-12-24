// 설치된 버전을 통째로 캐시에 두고, 사용자가 업데이트를 누를 때만 새 버전으로 바꾼다.
const BASE = self.registration.scope;
const PREFIX = `gachat:${new URL(BASE).pathname}:`;
const META = PREFIX + 'meta';
const ACTIVE = BASE + '__active';
let active; // 현재 버전의 캐시 이름

async function getActive() {
  if (active) return active;
  const hit = await (await caches.open(META)).match(ACTIVE);
  active = hit ? await hit.text() : null;
  return active;
}

async function sha256(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 모든 파일을 받아 해시까지 맞아야 교체한다. 하나라도 실패하면 기존 버전이 그대로 남는다.
async function installLatest() {
  const res = await fetch(`${BASE}version.json?latest=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('version.json ' + res.status);
  const info = await res.clone().json();
  const name = PREFIX + info.version;
  if (name === (await getActive())) return;

  const cache = await caches.open(name);
  try {
    await Promise.all(Object.entries(info.files).map(async ([path, hash]) => {
      const r = await fetch(`${BASE}${path}?v=${hash}`, { cache: 'reload' });
      if (!r.ok) throw new Error(`${path} ${r.status}`);
      if ((await sha256(await r.clone().arrayBuffer())) !== hash) throw new Error(`${path} 해시 불일치`);
      await cache.put(BASE + path, r);
    }));
    await cache.put(BASE + 'version.json', res);
  } catch (e) {
    await caches.delete(name);
    throw e;
  }
  await (await caches.open(META)).put(ACTIVE, new Response(name));
  active = name;
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && key !== META && key !== name) await caches.delete(key);
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    if (!(await getActive())) await installLatest();
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('message', (e) => {
  if (e.data !== 'update') return;
  e.waitUntil(installLatest().then(
    () => e.ports[0].postMessage({ ok: true }),
    (err) => e.ports[0].postMessage({ ok: false, error: String(err) }),
  ));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(BASE) || url.searchParams.has('latest')) return;
  e.respondWith((async () => {
    const name = await getActive();
    if (name) {
      const path = url.origin + url.pathname;
      const hit = await (await caches.open(name)).match(path === BASE ? BASE + 'index.html' : path);
      if (hit) return hit;
    }
    return fetch(e.request);
  })());
});
