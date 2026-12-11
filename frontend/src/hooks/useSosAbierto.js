import { useCallback, useEffect, useState } from 'react';

const leerDeUrl = () => new URLSearchParams(window.location.search).get('sos');

// SOS que se abrió desde una notificación: llega en la URL (/?sos=id) si la app estaba cerrada,
// o como mensaje del service worker si ya estaba abierta
export default function useSosAbierto(alAbrir) {
  const [id, setId] = useState(leerDeUrl);

  useEffect(() => {
    if (id) alAbrir?.();
    // solo al cargar: alAbrir cambia en cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mensaje = (evento) => {
      if (evento.data?.tipo !== 'abrir-sos' || typeof evento.data.id !== 'string') return;
      setId(evento.data.id);
      alAbrir?.();
    };
    navigator.serviceWorker?.addEventListener('message', mensaje);
    return () => navigator.serviceWorker?.removeEventListener('message', mensaje);
  }, [alAbrir]);

  const cerrar = useCallback(() => {
    setId(null);
    if (leerDeUrl()) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  return [id, cerrar];
}
