/* =========================================================
   SamTech — Service Worker
   Estratégia: Cache First com fallback para rede
   Objetivo: app 100% offline após o primeiro carregamento
   ========================================================= */

const CACHE_NAME = 'samtech-cache-v1';

/* Arquivos locais do app (obrigatórios para funcionar offline) */
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json'
];

/* Bibliotecas externas via CDN (usadas no app.js) */
const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/dexie@3.2.4/dist/dexie.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/signature_pad@4.1.7/dist/signature_pad.umd.min.js'
];

/* =========================================================
   INSTALL — pré-carrega o app shell + CDNs no cache
   ========================================================= */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // Cacheia o app shell (se algum falhar, instalação continua)
      await Promise.allSettled(
        APP_SHELL.map((url) =>
          cache.add(url).catch((err) =>
            console.warn('[SW] Falha ao cachear (shell):', url, err)
          )
        )
      );

      // Cacheia CDNs (se falhar, o app ainda tenta buscar na rede depois)
      await Promise.allSettled(
        CDN_ASSETS.map((url) =>
          cache.add(url).catch((err) =>
            console.warn('[SW] Falha ao cachear (CDN):', url, err)
          )
        )
      );

      // Ativa imediatamente sem esperar abas antigas fecharem
      await self.skipWaiting();
    })()
  );
});

/* =========================================================
   ACTIVATE — limpa caches antigos quando a versão muda
   ========================================================= */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => {
            console.log('[SW] Removendo cache antigo:', key);
            return caches.delete(key);
          })
      );
      // Assume o controle das abas abertas imediatamente
      await self.clients.claim();
    })()
  );
});

/* =========================================================
   FETCH — estratégia por tipo de requisição
   ========================================================= */
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Só lidamos com GET
  if (request.method !== 'GET') return;

  // Ignora esquemas não-http (chrome-extension, etc.)
  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;

  // ---------- Navegação (abrir o app) ----------
  // Network First: tenta rede, cai pro cache se offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, fresh.clone());
          return fresh;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cached =
            (await cache.match(request)) ||
            (await cache.match('./index.html')) ||
            (await cache.match('./'));
          return (
            cached ||
            new Response(
              '<h1>SamTech</h1><p>Você está offline e o app ainda não foi carregado. Conecte-se à internet uma vez.</p>',
              { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            )
          );
        }
      })()
    );
    return;
  }

  // ---------- Demais assets (CSS, JS, CDN, ícones) ----------
  // Cache First: responde rápido; se não tiver, busca na rede e guarda.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const fresh = await fetch(request);
        // Só cacheia respostas válidas (status 200 e basic/cors)
        if (
          fresh &&
          fresh.status === 200 &&
          (fresh.type === 'basic' || fresh.type === 'cors')
        ) {
          cache.put(request, fresh.clone());
        }
        return fresh;
      } catch {
        // Fallback final: nada em cache e sem rede
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});

/* =========================================================
   MENSAGENS — permite forçar atualização pelo app.js
   ========================================================= */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
