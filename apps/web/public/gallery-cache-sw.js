const workerPath = new URL(self.location.href).pathname.split("/").filter(Boolean);
const rawVersion = workerPath[1] || "dev";
const version = rawVersion.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "dev";
const appCacheName = `liting-app-${version}`;
const staticCacheName = `liting-static-${version}`;
const imageCacheName = "liting-images-v1";
const imageHosts = new Set(["iili.io", "freeimage.host"]);
const privatePrefixes = [
  "/admin",
  "/api/v1/admin",
  "/api/v1/auth",
  "/api/v1/access",
  "/api/internal",
  "/cache-version",
  "/cache-worker",
  "/gallery-cache-sw.js",
];
const maxAppEntries = 200;
const maxStaticEntries = 300;
const maxImageEntries = 600;
const networkTimeoutMs = 8000;
const imageTimeoutMs = 8000;
let imageOperations = Promise.resolve();

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              (name.startsWith("liting-app-") &&
                name !== appCacheName) ||
              (name.startsWith("liting-static-") &&
                name !== staticCacheName),
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

function isPrivate(pathname) {
  return privatePrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function imageKey(input) {
  let url;
  try {
    url = new URL(input, self.location.origin);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    !imageHosts.has(url.hostname.toLowerCase())
  ) {
    return null;
  }
  url.searchParams.delete("retry");
  return new Request(url.href, {
    mode: "no-cors",
    credentials: "include",
  });
}

async function trimCache(cache, maximum) {
  const keys = await cache.keys();
  for (let index = 0; index < keys.length - maximum; index += 1) {
    await cache.delete(keys[index]);
  }
}

async function touchImage(key, response) {
  const cache = await caches.open(imageCacheName);
  await cache.delete(key);
  await cache.put(key, response);
  await trimCache(cache, maxImageEntries);
}

async function fetchImage(request, cache) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), imageTimeoutMs);
  try {
    return await fetch(request, {
      cache,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function cacheImage(input) {
  const key = imageKey(input);
  if (!key) return;
  const cache = await caches.open(imageCacheName);
  const existing = await cache.match(key);
  if (existing) {
    await touchImage(key, existing.clone());
    return;
  }
  const response = await fetchImage(key, "force-cache");
  if (response.type !== "opaque" && !response.ok) return;
  await touchImage(key, response);
}

async function purgeImage(input) {
  const key = imageKey(input);
  if (!key) return;
  const cache = await caches.open(imageCacheName);
  await cache.delete(key);
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "GET_CACHE_VERSION") {
    event.ports[0]?.postMessage({ version });
    return;
  }
  const input = event.data?.url;
  if (typeof input !== "string") return;
  if (event.data?.type === "CACHE_IMAGE") {
    imageOperations = imageOperations
      .then(() => cacheImage(input))
      .catch(() => undefined);
    event.waitUntil(imageOperations);
  } else if (event.data?.type === "PURGE_IMAGE") {
    imageOperations = imageOperations
      .then(() => purgeImage(input))
      .catch(() => undefined);
    event.waitUntil(imageOperations);
  }
});

async function cachedImage(request) {
  const key = imageKey(request.url);
  if (!key) return fetchImage(request, "default");
  const cache = await caches.open(imageCacheName);
  const cached = await cache.match(key);
  if (!cached) return fetchImage(request, "default");
  try {
    await touchImage(key, cached.clone());
  } catch {
    // A full or evicted cache must never prevent a cached image from rendering.
  }
  return cached;
}

async function cacheFirst(request, cacheName, maximum) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    try {
      await cache.put(request, response.clone());
      await trimCache(cache, maximum);
    } catch {
      // Cache quota or an uncacheable response should not block the network result.
    }
  }
  return response;
}

function offlineResponse(request) {
  if (request.mode === "navigate") {
    return new Response(
      '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>暂时离线</title><body><main><h1>网络暂时不可用</h1><p>请恢复网络连接后重试。</p></main></body></html>',
      {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }
  return Response.json(
    { error: "网络暂时不可用" },
    {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function networkFirst(request) {
  const cache = await caches.open(appCacheName);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), networkTimeoutMs);
  try {
    const response = await fetch(request, {
      cache: "no-cache",
      signal: controller.signal,
    });
    if (
      response.ok &&
      response.type === "basic" &&
      !response.headers.has("set-cookie")
    ) {
      try {
        await cache.put(request, response.clone());
        await trimCache(cache, maxAppEntries);
      } catch {
        // Serve fresh content even when browser storage is unavailable or full.
      }
    }
    return response;
  } catch {
    try {
      const cached = await cache.match(request);
      if (cached) return cached;
    } catch {
      // Fall through to the explicit offline response.
    }
    return offlineResponse(request);
  } finally {
    clearTimeout(timeout);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (
    request.destination === "image" &&
    imageHosts.has(url.hostname.toLowerCase())
  ) {
    event.respondWith(cachedImage(request));
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (isPrivate(url.pathname)) {
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      cacheFirst(request, staticCacheName, maxStaticEntries),
    );
    return;
  }
  event.respondWith(networkFirst(request));
});
