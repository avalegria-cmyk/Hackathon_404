import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Teselas (imágenes del mapa) en tres capas, de la más rápida a la que necesita internet:
//   1. Archivo MBTiles local (mapa de Ecuador empaquetado): funciona sin internet
//   2. Copia guardada en disco de teselas ya vistas
//   3. Servidor de teselas en internet (OpenStreetMap por defecto); lo que llega se guarda en la copia
// El navegador solo habla con /api/puntos-seguros/teselas/..., así no hay que abrir la política de seguridad (CSP) del frontend.

const MAX_ZOOM = 19;

export function crearTeselas({ mbtiles, carpetaCache, urlRemota, tiempoMs = 8000, fetchFn = fetch }) {
  let db = null;
  if (mbtiles && existsSync(mbtiles)) {
    db = new DatabaseSync(mbtiles, { readOnly: true });
  }
  // MBTiles guarda las filas al revés (esquema TMS)
  const leerMbtiles = db && db.prepare('SELECT tile_data FROM tiles WHERE zoom_level = ? AND tile_column = ? AND tile_row = ?');
  let cacheActiva = false;
  if (carpetaCache) {
    try {
      mkdirSync(carpetaCache, { recursive: true });
      cacheActiva = true;
    } catch {
      cacheActiva = false; // sistema de solo lectura sin volumen: se sigue sin copia
    }
  }

  const rutaCache = (z, x, y) => join(carpetaCache, String(z), String(x), `${y}.png`);

  return {
    tieneMapaLocal: Boolean(db),
    async obtener(z, x, y) {
      if (![z, x, y].every(Number.isInteger) || z < 0 || z > MAX_ZOOM || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) {
        return null;
      }
      if (leerMbtiles) {
        const fila = leerMbtiles.get(z, x, 2 ** z - 1 - y);
        if (fila) return { datos: Buffer.from(fila.tile_data), origen: 'mbtiles' };
      }
      if (cacheActiva && existsSync(rutaCache(z, x, y))) {
        return { datos: readFileSync(rutaCache(z, x, y)), origen: 'cache' };
      }
      if (!urlRemota) return null;
      try {
        const url = urlRemota.replace('{z}', z).replace('{x}', x).replace('{y}', y);
        // La política de OpenStreetMap pide identificar la aplicación con un User-Agent propio
        const respuesta = await fetchFn(url, {
          signal: AbortSignal.timeout(tiempoMs),
          headers: { 'User-Agent': 'Hackathon404-PuntosSeguros/1.0 (proyecto academico de gestion de riesgos)' },
        });
        if (!respuesta.ok) return null;
        const datos = Buffer.from(await respuesta.arrayBuffer());
        if (cacheActiva) {
          try {
            mkdirSync(join(carpetaCache, String(z), String(x)), { recursive: true });
            writeFileSync(rutaCache(z, x, y), datos);
          } catch {
            // disco lleno o sin permiso: se sirve igual
          }
        }
        return { datos, origen: 'remoto' };
      } catch {
        return null;
      }
    },
  };
}
