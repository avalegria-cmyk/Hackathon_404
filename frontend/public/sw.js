// Service worker: recibe los avisos de SOS cercanos aunque la app esté cerrada (Web Push).
// El contenido llega cifrado desde el módulo 4; aquí solo se muestra la notificación.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));

const distancia = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

self.addEventListener('push', (evento) => {
  let aviso = {};
  try {
    aviso = evento.data?.json() ?? {};
  } catch {
    return;
  }
  if (aviso.tipo !== 'sos' || typeof aviso.id !== 'string') return;
  const personas = Number(aviso.personas) || 1;
  const quien = personas === 1 ? 'Una persona pide' : `${personas} personas piden`;
  evento.waitUntil(self.registration.showNotification(`SOS a ${distancia(Number(aviso.distancia_m) || 0)} de ti`, {
    body: `${quien} ayuda cerca de ti. Toca para ver dónde y cómo llegar.`,
    icon: '/icono.svg',
    badge: '/icono.svg',
    tag: `sos-${aviso.id}`,
    requireInteraction: true,
    vibrate: [300, 100, 300, 100, 300],
    data: { url: `/?sos=${encodeURIComponent(aviso.id)}` },
  }));
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const url = evento.notification.data?.url ?? '/';
  evento.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const ventana = abiertas.find((c) => new URL(c.url).origin === self.location.origin);
    if (ventana) {
      await ventana.focus();
      ventana.postMessage({ tipo: 'abrir-sos', id: new URL(url, self.location.origin).searchParams.get('sos') });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
