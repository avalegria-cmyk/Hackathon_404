// Dirección del servidor. En el navegador es la misma página (Nginx reenvía /api/...).
// En la APK la app vive dentro del celular, así que hay que decirle dónde está el servidor (por ejemplo, la PC en el Wi-Fi)

const CLAVE = 'servidor';

export const esApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

export const urlServidor = () => (esApp() ? localStorage.getItem(CLAVE) : null) || import.meta.env.VITE_API_URL || '';

export const servidorConfigurado = () => !esApp() || Boolean(localStorage.getItem(CLAVE));

// Acepta "192.168.1.20:8080", "http://192.168.1.20:8080/" o "https://dominio"
export const normalizar = (texto) => {
  let t = String(texto ?? '').trim().replace(/\/+$/, '');
  if (t && !/^https?:\/\//i.test(t)) t = `http://${t}`;
  const url = new URL(t);
  return url.origin;
};

// Comprueba que en esa dirección responde el sistema antes de guardarla
export async function probarServidor(url) {
  const control = new AbortController();
  const espera = setTimeout(() => control.abort(), 6000);
  try {
    const r = await fetch(`${url}/api/auth/salud`, { signal: control.signal });
    if (!r.ok) throw new Error();
  } catch {
    throw new Error('No se encontró el sistema en esa dirección. Revisa la IP, el puerto y que el celular esté en el mismo Wi-Fi.');
  } finally {
    clearTimeout(espera);
  }
}

export const guardarServidor = (url) => localStorage.setItem(CLAVE, url);
