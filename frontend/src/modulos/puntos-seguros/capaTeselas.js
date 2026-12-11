import L from 'leaflet';
import { urlServidor } from '../../servidor.js';

// Capa de mapa que funciona con y sin internet.
// Cada tesela se pide al servicio (/api/puntos-seguros/teselas/...), que la saca de su MBTiles, de su copia o de OpenStreetMap.
// Además se guarda en el celular (Cache API): lo que ya se vio, o lo que se guardó con "Guardar esta zona", se ve sin conexión.
// Se muestra como data: URL porque la política de seguridad del frontend solo permite imágenes propias o data:.

const CACHE = 'puntos-seguros-teselas-v1';
const VACIA = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const hayCache = () => typeof caches !== 'undefined';
export const urlTesela = (z, x, y) => `${urlServidor()}/api/puntos-seguros/teselas/${z}/${x}/${y}.png`;

const aDataUrl = (blob) => new Promise((resolver, rechazar) => {
  const lector = new FileReader();
  lector.onload = () => resolver(lector.result);
  lector.onerror = rechazar;
  lector.readAsDataURL(blob);
});

async function traerTesela(url) {
  if (hayCache()) {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(url);
    // Con internet se usa la copia del celular igual: es más rápida y ahorra datos
    if (guardada) return guardada.blob();
    const respuesta = await fetch(url);
    if (!respuesta.ok) throw new Error('sin tesela');
    await cache.put(url, respuesta.clone());
    return respuesta.blob();
  }
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error('sin tesela');
  return respuesta.blob();
}

export const CapaTeselas = L.GridLayer.extend({
  createTile(coords, listo) {
    const img = document.createElement('img');
    img.alt = '';
    img.setAttribute('role', 'presentation');
    traerTesela(urlTesela(coords.z, coords.x, coords.y))
      .then(aDataUrl)
      .then((dato) => {
        img.onload = () => listo(null, img);
        img.src = dato;
      })
      .catch(() => {
        // Sin conexión y sin copia: imagen transparente (se ve el fondo suave del mapa)
        img.onload = () => listo(null, img);
        img.src = VACIA;
      });
    return img;
  },
});

const aTesela = (lat, lon, z) => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return {
    x: Math.floor(((lon + 180) / 360) * n),
    y: Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n),
  };
};

// Lista de teselas para guardar la zona visible desde el zoom actual hasta zoom + niveles
export function teselasDeZona(limites, zoomInicial, niveles = 3, maximo = 600) {
  const lista = [];
  for (let z = zoomInicial; z <= Math.min(zoomInicial + niveles, 17); z += 1) {
    const a = aTesela(limites.getNorth(), limites.getWest(), z);
    const b = aTesela(limites.getSouth(), limites.getEast(), z);
    for (let x = a.x; x <= b.x; x += 1) for (let y = a.y; y <= b.y; y += 1) lista.push([z, x, y]);
    if (lista.length > maximo) return null;
  }
  return lista;
}

// Descarga y guarda en el celular las teselas de la zona. alAvanzar(hechas, total)
export async function guardarZona(lista, alAvanzar) {
  if (!hayCache()) throw new Error('Este navegador no permite guardar el mapa (se necesita https)');
  let hechas = 0;
  let fallidas = 0;
  for (let i = 0; i < lista.length; i += 6) {
    // De 6 en 6 para no saturar la conexión ni el servidor de teselas
    // eslint-disable-next-line no-await-in-loop
    const r = await Promise.allSettled(lista.slice(i, i + 6).map(([z, x, y]) => traerTesela(urlTesela(z, x, y))));
    fallidas += r.filter((x) => x.status === 'rejected').length;
    hechas += r.length;
    alAvanzar?.(hechas, lista.length);
  }
  return { guardadas: hechas - fallidas, fallidas };
}

export async function tamanoGuardado() {
  if (!hayCache()) return 0;
  const cache = await caches.open(CACHE);
  return (await cache.keys()).length;
}

export async function borrarMapaGuardado() {
  if (hayCache()) await caches.delete(CACHE);
}
