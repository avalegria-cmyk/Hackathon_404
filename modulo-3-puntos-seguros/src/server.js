import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirAlmacen } from './almacen.js';
import { crearApp } from './app.js';
import { crearRutas } from './rutas.js';
import { crearTeselas } from './teselas.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const entorno = process.env;

if (!entorno.JWT_SECRET) {
  console.error('Falta JWT_SECRET. Copia .env.example a .env con el mismo secreto de servicio-auth.');
  process.exit(1);
}

const carpetaDatos = entorno.DATOS_DIR ?? join(RAIZ, 'datos');
const semilla = join(RAIZ, 'semilla', 'albergues-sngr-2016.json');
const { meta } = JSON.parse(readFileSync(semilla, 'utf8'));

const almacen = abrirAlmacen(entorno.DB_PATH ?? join(carpetaDatos, 'puntos.db'), semilla);
const teselas = crearTeselas({
  mbtiles: entorno.MBTILES_PATH ?? join(carpetaDatos, 'ecuador.mbtiles'),
  carpetaCache: entorno.TESELAS_CACHE ?? join(carpetaDatos, 'teselas'),
  // Vacío = solo mapa local y copia guardada (modo totalmente sin internet)
  urlRemota: entorno.TESELAS_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
});
const rutas = crearRutas({ osrmUrl: entorno.OSRM_URL ?? 'https://router.project-osrm.org' });

const app = crearApp({
  almacen, secreto: entorno.JWT_SECRET, rutas, teselas, meta, radioKm: Number(entorno.RADIO_ALBERGUE_KM ?? 15),
});

const puerto = Number(entorno.PORT ?? 4003);
const servidor = createServer(app);
servidor.requestTimeout = 30_000;
servidor.listen(puerto, () => {
  console.log(`Puntos seguros escuchando en el puerto ${puerto} · ${almacen.puntos().length} puntos · mapa local: ${teselas.tieneMapaLocal ? 'sí' : 'no'}`);
});

const cerrar = () => servidor.close(() => { almacen.cerrar(); process.exit(0); });
process.on('SIGTERM', cerrar);
process.on('SIGINT', cerrar);
