import { TIPOS } from './almacen.js';
import { enEcuador } from './geo.js';
import { sha256, textoLimpio } from './seguridad.js';

// Convierte un GeoJSON (por ejemplo, exportado de ArcGIS, del geoportal del IGM o de Overpass/OpenStreetMap)
// o un CSV con columnas lat y lon en puntos seguros listos para guardar.
const MAXIMO = 5000;

// Etiquetas de OpenStreetMap que corresponden a cada capa
const tipoDesdeOsm = (p) => {
  if (p.emergency === 'assembly_point') return 'punto_encuentro';
  if (p.social_facility === 'shelter' || p.amenity === 'shelter' || p.emergency === 'shelter') return 'albergue';
  return null;
};

const numero = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const normalizar = (props, lat, lon, tipoPorDefecto, origen) => {
  const tipo = TIPOS[props.tipo] ? props.tipo : (tipoDesdeOsm(props) ?? tipoPorDefecto);
  if (!TIPOS[tipo] || !enEcuador(lat, lon)) return null;
  const nombre = textoLimpio(props.nombre ?? props.name ?? props.NOMBRE ?? props.Nombre ?? '', 160) || TIPOS[tipo];
  // Id estable: el mismo punto importado dos veces no se duplica
  const id = `imp-${sha256(`${tipo}|${lat.toFixed(5)}|${lon.toFixed(5)}|${nombre.toLowerCase()}`).slice(0, 16)}`;
  const personas = numero(props.personas ?? props.capacidad ?? props.capacity);
  return {
    id, tipo, nombre, origen,
    provincia: textoLimpio(props.provincia ?? props.PROVINCIA ?? '', 80),
    canton: textoLimpio(props.canton ?? props.CANTON ?? props['addr:city'] ?? '', 80),
    parroquia: textoLimpio(props.parroquia ?? props.PARROQUIA ?? '', 80),
    sector: textoLimpio(props.sector ?? '', 120),
    direccion: textoLimpio(props.direccion ?? props['addr:street'] ?? '', 200),
    personas: personas && personas > 0 ? Math.round(personas) : null,
    familias: null,
    calificacion: '',
    eventos: ['otros'],
    lat: Math.round(lat * 1e5) / 1e5,
    lon: Math.round(lon * 1e5) / 1e5,
    precision: 'importada',
    estado: 'activo',
  };
};

function desdeGeojson(geo, tipo, origen) {
  const elementos = geo?.type === 'FeatureCollection' ? geo.features : (Array.isArray(geo?.elements) ? geo.elements : null);
  if (!Array.isArray(elementos)) throw new Error('El GeoJSON debe ser una FeatureCollection (o la salida JSON de Overpass)');
  return elementos.slice(0, MAXIMO).map((f) => {
    // Salida JSON de Overpass: { lat, lon, tags } o { center: { lat, lon } }
    if (f.tags) return normalizar(f.tags, numero(f.lat ?? f.center?.lat), numero(f.lon ?? f.center?.lon), tipo, origen);
    const g = f.geometry;
    if (!g) return null;
    let coord = null;
    if (g.type === 'Point') coord = g.coordinates;
    else if (g.type === 'Polygon') coord = g.coordinates[0]?.[0];
    else if (g.type === 'MultiPoint') coord = g.coordinates[0];
    if (!Array.isArray(coord)) return null;
    return normalizar(f.properties ?? {}, numero(coord[1]), numero(coord[0]), tipo, origen);
  }).filter(Boolean);
}

// CSV sencillo con encabezado. Acepta coma o punto y coma y comillas dobles
function desdeCsv(texto, tipo, origen) {
  const lineas = String(texto).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lineas.length < 2) throw new Error('El CSV no tiene filas');
  const separador = (lineas[0].match(/;/g) ?? []).length > (lineas[0].match(/,/g) ?? []).length ? ';' : ',';
  const partir = (linea) => {
    const celdas = [];
    let actual = '';
    let comillas = false;
    for (const ch of linea) {
      if (ch === '"') comillas = !comillas;
      else if (ch === separador && !comillas) { celdas.push(actual); actual = ''; } else actual += ch;
    }
    celdas.push(actual);
    return celdas.map((c) => c.trim());
  };
  const cabecera = partir(lineas[0]).map((c) => c.toLowerCase());
  const col = (nombres) => cabecera.findIndex((c) => nombres.includes(c));
  const iLat = col(['lat', 'latitud', 'latitude', 'y']);
  const iLon = col(['lon', 'lng', 'longitud', 'longitude', 'x']);
  if (iLat < 0 || iLon < 0) throw new Error('El CSV necesita columnas lat y lon (o latitud y longitud)');
  return lineas.slice(1, MAXIMO + 1).map((linea) => {
    const celdas = partir(linea);
    const props = Object.fromEntries(cabecera.map((c, i) => [c, celdas[i]]));
    return normalizar(props, numero(celdas[iLat]), numero(celdas[iLon]), tipo, origen);
  }).filter(Boolean);
}

export function leerImportacion({ formato, contenido, tipo = 'albergue', origen = 'importado' }) {
  if (!TIPOS[tipo]) throw new Error(`Tipo no válido. Usa: ${Object.keys(TIPOS).join(', ')}`);
  const fuente = textoLimpio(origen, 60) || 'importado';
  if (formato === 'csv') return desdeCsv(contenido, tipo, fuente);
  const geo = typeof contenido === 'string' ? JSON.parse(contenido) : contenido;
  return desdeGeojson(geo, tipo, fuente);
}
