/* CuotaClara: recibe los avisos (Web Push) y los enseña. No guarda nada en caché. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  var base = self.registration.scope;
  e.waitUntil(self.registration.showNotification(d.title || 'CuotaClara', {
    body: d.body || '',
    icon: base + 'apple-touch-icon.png',
    tag: 'cuotasapp',
    data: { url: typeof d.url === 'string' && d.url.indexOf(base) === 0 ? d.url : base },
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (ventanas) {
    for (var i = 0; i < ventanas.length; i++) {
      var v = ventanas[i];
      if ('focus' in v) {
        if ('navigate' in v) v.navigate(url).catch(function () {});
        return v.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
