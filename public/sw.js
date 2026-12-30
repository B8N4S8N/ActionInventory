self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open("static1")
      .then((c) => c.addAll(["/icon-192.png", "/offline.html"])),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate")
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
