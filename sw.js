/* 釜山大冒險（童趣版）Service Worker
   讓 App 可以安裝到手機桌面，並在沒網路時也能打開基本頁面。
   上傳 GitHub Pages 時，這個檔案要和 index.html 放在同一個資料夾（repo 根目錄）。
   之後更新 index.html 時，把下面 CACHE_NAME 的版號 +1，手機就會抓新版。 */
var CACHE_NAME = "busan-cute-v5";
var RUNTIME_CACHE = "busan-cute-runtime-v5";

/* 以 sw.js 所在位置為基準組出網址（在 repo 根目錄時就是網站根目錄） */
function baseUrl() {
  return self.registration.scope.replace(/assets\/$/, "");
}
function coreUrls() {
  var base = baseUrl();
  return [
    base,
    base + "index.html",
    base + "manifest.webmanifest",
    base + "icon-192.png",
    base + "icon-512.png",
    base + "maskable-512.png",
    base + "apple-touch-icon.png",
    base + "assets/hero.webp",
    base + "assets/icon-192.png",
    base + "assets/manifest.webmanifest"
  ];
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      /* 逐個快取，某個檔案不存在也不會讓整個安裝失敗 */
      return Promise.all(coreUrls().map(function (url) {
        return cache.add(url).catch(function () { /* 忽略缺檔 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME && key !== RUNTIME_CACHE) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* 只快取 App 本身與這些 CDN 函式庫；Firebase 資料、Naver 地圖一律走網路 */
var CDN_HOSTS = [
  "cdn.tailwindcss.com",
  "unpkg.com",
  "www.gstatic.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com"
];

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  /* 開頁面（導覽）：先抓網路最新版，沒網路時用快取的 index.html */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(baseUrl() + "index.html", copy);
        });
        return res;
      }).catch(function () {
        return caches.match(baseUrl() + "index.html", { ignoreSearch: true })
          .then(function (cached) { return cached || caches.match(baseUrl()); });
      })
    );
    return;
  }

  var sameOrigin = url.origin === self.location.origin;
  var isCdn = CDN_HOSTS.indexOf(url.hostname) !== -1;
  if (!sameOrigin && !isCdn) return;

  /* 圖片、圖示、CDN 函式庫：先用快取（快、離線可用），背景再更新 */
  event.respondWith(
    caches.match(req, { ignoreSearch: sameOrigin }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === "opaque")) {
          var copy = res.clone();
          caches.open(RUNTIME_CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
