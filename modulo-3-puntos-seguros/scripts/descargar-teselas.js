// Guarda en la copia local las teselas de una zona para usar el mapa sin internet.
//
//   npm run teselas -- --zona=-1.05,-78.75,-0.80,-78.45 --zoom=8-15
//   (sur,oeste,norte,este) — el ejemplo cubre Latacunga y Salcedo
//
// La política de uso de tile.openstreetmap.org NO permite descargar zonas grandes. Este script se limita a
// MAXIMO teselas y espera entre cada una. Para todo el país, usa un archivo MBTiles generado con una fuente
// que lo permita (por ejemplo, tu propio servidor de teselas o un extracto de OpenMapTiles) y ponlo en
// datos/ecuador.mbtiles: el servicio lo lee solo.
import { join } from 'node:path';
import { crearTeselas } from '../src/teselas.js';

const MAXIMO = 3000;
const PAUSA_MS = 150;

const argumentos = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const zona = (argumentos.zona ?? '').split(',').map(Number);
const [zMin, zMax] = (argumentos.zoom ?? '8-14').split('-').map(Number);
if (zona.length !== 4 || zona.some(Number.isNaN)) {
  console.error('Uso: npm run teselas -- --zona=sur,oeste,norte,este --zoom=8-15');
  process.exit(1);
}
const [sur, oeste, norte, este] = zona;

const aTesela = (lat, lon, z) => {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return { x, y };
};

const lista = [];
for (let z = zMin; z <= zMax; z += 1) {
  const a = aTesela(norte, oeste, z);
  const b = aTesela(sur, este, z);
  for (let x = a.x; x <= b.x; x += 1) for (let y = a.y; y <= b.y; y += 1) lista.push([z, x, y]);
}
if (lista.length > MAXIMO) {
  console.error(`La zona necesita ${lista.length} teselas (máximo ${MAXIMO}). Achica la zona o baja el zoom máximo.`);
  process.exit(1);
}

const teselas = crearTeselas({
  carpetaCache: process.env.TESELAS_CACHE ?? join(process.env.DATOS_DIR ?? 'datos', 'teselas'),
  urlRemota: process.env.TESELAS_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
});
let listas = 0;
for (const [z, x, y] of lista) {
  // eslint-disable-next-line no-await-in-loop
  const t = await teselas.obtener(z, x, y);
  if (t) listas += 1;
  if (t?.origen === 'remoto') await new Promise((r) => { setTimeout(r, PAUSA_MS); }); // eslint-disable-line no-await-in-loop
  process.stdout.write(`\r${listas}/${lista.length} teselas`);
}
console.log('\nListo. El mapa de esa zona ya funciona sin internet.');
