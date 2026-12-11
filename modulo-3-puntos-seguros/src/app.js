import { ESTADOS, ESTADOS_SOS, EVENTOS, TIPOS } from './almacen.js';
import { buscarCercanos } from './cercanos.js';
import { distanciaKm, enEcuador, leerCoordenada } from './geo.js';
import { leerImportacion } from './importador.js';
import { crearLimitador, esOperador, textoLimpio, usuarioDe } from './seguridad.js';
import { validarPaquete } from './sos.js';

const PREFIJO = '/api/puntos-seguros';
const LIMITE_CUERPO = 256 * 1024; // 256 KB
const LIMITE_IMPORTACION = 8 * 1024 * 1024; // 8 MB solo para importar capas

const CABECERAS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

const json = (res, estado, datos, extra = {}) => {
  res.writeHead(estado, { ...CABECERAS, ...extra });
  res.end(JSON.stringify(datos));
};

const leerCuerpo = (req, limite) => new Promise((resolver, rechazar) => {
  let tamano = 0;
  const partes = [];
  req.on('data', (parte) => {
    tamano += parte.length;
    if (tamano > limite) {
      rechazar(new ErrorHttp(413, 'El contenido es demasiado grande'));
      req.destroy();
      return;
    }
    partes.push(parte);
  });
  req.on('end', () => {
    if (!partes.length) return resolver({});
    try {
      resolver(JSON.parse(Buffer.concat(partes).toString('utf8')));
    } catch {
      rechazar(new ErrorHttp(400, 'El cuerpo debe ser JSON válido'));
    }
  });
  req.on('error', rechazar);
});

const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Lo que se publica de cada punto (todo es información pública del listado de la SNGR)
const publico = (p) => p && ({
  id: p.id, tipo: p.tipo, nombre: p.nombre, provincia: p.provincia, canton: p.canton, parroquia: p.parroquia,
  sector: p.sector, direccion: p.direccion, familias: p.familias, personas: p.personas, calificacion: p.calificacion,
  eventos: p.eventos, refugio_temporal: p.refugio_temporal, lat: p.lat, lon: p.lon, precision: p.precision,
  estado: p.estado, origen: p.origen, actualizado: p.actualizado, ...(p.distancia ? { distancia: p.distancia } : {}),
});

function validarPunto(datos, parcial = false) {
  const p = {};
  if (!parcial || datos.tipo !== undefined) {
    if (!TIPOS[datos.tipo]) throw new ErrorHttp(400, `tipo debe ser uno de: ${Object.keys(TIPOS).join(', ')}`);
    p.tipo = datos.tipo;
  }
  if (!parcial || datos.nombre !== undefined) {
    p.nombre = textoLimpio(datos.nombre, 160);
    if (p.nombre.length < 3) throw new ErrorHttp(400, 'El nombre debe tener al menos 3 letras');
  }
  if (!parcial || datos.lat !== undefined || datos.lon !== undefined) {
    const lat = Number(datos.lat);
    const lon = Number(datos.lon);
    if (!enEcuador(lat, lon)) throw new ErrorHttp(400, 'Las coordenadas deben estar dentro de Ecuador');
    p.lat = Math.round(lat * 1e6) / 1e6;
    p.lon = Math.round(lon * 1e6) / 1e6;
    p.precision = 'verificada'; // un operador la ubicó en el mapa
  }
  for (const campo of ['provincia', 'canton', 'parroquia', 'sector', 'direccion']) {
    if (datos[campo] !== undefined) p[campo] = textoLimpio(datos[campo], campo === 'direccion' ? 200 : 120);
  }
  for (const campo of ['personas', 'familias']) {
    if (datos[campo] !== undefined) {
      const n = Number(datos[campo]);
      if (!Number.isInteger(n) || n < 0 || n > 20000) throw new ErrorHttp(400, `${campo} debe ser un entero entre 0 y 20000`);
      p[campo] = n;
    }
  }
  if (datos.estado !== undefined) {
    if (!ESTADOS.includes(datos.estado)) throw new ErrorHttp(400, `estado debe ser uno de: ${ESTADOS.join(', ')}`);
    p.estado = datos.estado;
  }
  if (datos.eventos !== undefined) {
    if (!Array.isArray(datos.eventos) || !datos.eventos.every((e) => EVENTOS.includes(e))) {
      throw new ErrorHttp(400, `eventos debe ser una lista con: ${EVENTOS.join(', ')}`);
    }
    p.eventos = [...new Set(datos.eventos)];
  }
  return p;
}

export function crearApp({ almacen, secreto, rutas, teselas, radioKm = 15, meta = {} }) {
  const limitarSos = crearLimitador({ maximo: 6, ventanaMs: 60_000 });
  const limitarRelevo = crearLimitador({ maximo: 30, ventanaMs: 60_000 });
  const limitarRutas = crearLimitador({ maximo: 60, ventanaMs: 60_000 });

  const exigirOperador = (req) => {
    const usuario = usuarioDe(req, secreto);
    if (!usuario) throw new ErrorHttp(401, 'Inicia sesión para continuar');
    if (!esOperador(usuario)) throw new ErrorHttp(403, 'Solo un operador puede hacer esto');
    return usuario;
  };
  const ipDe = (req) => String(req.headers['x-real-ip'] ?? req.socket.remoteAddress ?? 'desconocida');

  const filtrar = (params) => {
    const tipos = (params.get('tipo') ?? '').split(',').filter((t) => TIPOS[t]);
    const evento = EVENTOS.includes(params.get('evento')) ? params.get('evento') : null;
    const provincia = sinTildes(params.get('provincia'));
    const canton = sinTildes(params.get('canton'));
    const parroquia = sinTildes(params.get('parroquia'));
    const q = sinTildes(textoLimpio(params.get('q'), 80));
    return almacen.puntos().filter((p) => (!tipos.length || tipos.includes(p.tipo))
      && (!evento || p.tipo !== 'albergue' || p.eventos.includes(evento))
      && (!provincia || sinTildes(p.provincia) === provincia)
      && (!canton || sinTildes(p.canton) === canton)
      && (!parroquia || sinTildes(p.parroquia) === parroquia)
      && (!q || sinTildes(`${p.nombre} ${p.parroquia} ${p.canton} ${p.sector} ${p.direccion}`).includes(q)));
  };

  const contar = (lista) => {
    const porTipo = Object.fromEntries(Object.keys(TIPOS).map((t) => [t, 0]));
    let personas = 0;
    for (const p of lista) {
      porTipo[p.tipo] += 1;
      if (p.tipo === 'albergue' && p.estado !== 'cerrado') personas += p.personas ?? 0;
    }
    return { total: lista.length, por_tipo: porTipo, capacidad_personas: personas };
  };

  async function atender(req, res, url) {
    const ruta = url.pathname.slice(PREFIJO.length).replace(/\/+$/, '') || '/';
    const params = url.searchParams;
    const metodo = req.method;

    if (metodo === 'GET' && ruta === '/salud') {
      return json(res, 200, { estado: 'ok', servicio: 'puntos-seguros', puntos: almacen.puntos().length, mapa_local: teselas.tieneMapaLocal });
    }

    // Capas y catálogos para los filtros (provincia → cantón → parroquia), como en el visor de la SNGR
    if (metodo === 'GET' && ruta === '/capas') {
      return json(res, 200, { tipos: TIPOS, eventos: EVENTOS, estados: ESTADOS, fuente: meta });
    }
    if (metodo === 'GET' && ruta === '/catalogo') {
      const arbol = {};
      for (const p of almacen.puntos()) {
        if (!p.provincia) continue;
        arbol[p.provincia] ??= {};
        arbol[p.provincia][p.canton] ??= new Set();
        if (p.parroquia) arbol[p.provincia][p.canton].add(p.parroquia);
      }
      const ordenado = Object.fromEntries(Object.keys(arbol).sort().map((prov) => [prov,
        Object.fromEntries(Object.keys(arbol[prov]).sort().map((c) => [c, [...arbol[prov][c]].sort()]))]));
      return json(res, 200, ordenado, { 'Cache-Control': 'public, max-age=300' });
    }

    if (metodo === 'GET' && (ruta === '/puntos' || ruta === '/')) {
      const lista = filtrar(params);
      return json(res, 200, { ...contar(lista), puntos: lista.map(publico), fuente: meta });
    }
    if (metodo === 'GET' && ruta === '/resumen') {
      const lista = filtrar(params);
      const porProvincia = {};
      for (const p of lista) {
        porProvincia[p.provincia || 'Sin provincia'] ??= { total: 0, personas: 0 };
        porProvincia[p.provincia || 'Sin provincia'].total += 1;
        porProvincia[p.provincia || 'Sin provincia'].personas += p.personas ?? 0;
      }
      return json(res, 200, { ...contar(lista), por_provincia: porProvincia });
    }

    const enPunto = ruta.match(/^\/puntos\/([a-z0-9-]{3,40})$/i);
    if (enPunto && metodo === 'GET') {
      const p = almacen.punto(enPunto[1]);
      if (!p) throw new ErrorHttp(404, 'No existe ese punto');
      return json(res, 200, publico(p));
    }

    // Lo que usa el módulo 1 cuando detecta un riesgo: el punto seguro más cercano a una persona
    if (metodo === 'GET' && ruta === '/cercanos') {
      const lat = Number(params.get('lat'));
      const lon = Number(params.get('lon'));
      if (!enEcuador(lat, lon)) throw new ErrorHttp(400, 'lat y lon deben estar dentro de Ecuador');
      const evento = EVENTOS.includes(params.get('evento')) ? params.get('evento') : null;
      const limite = Math.min(Math.max(Number.parseInt(params.get('limite') ?? '5', 10) || 5, 1), 20);
      const r = buscarCercanos(almacen.puntos(), { lat, lon, evento, limite, radioKm });
      return json(res, 200, {
        ...r,
        recomendado: publico(r.recomendado),
        albergues: r.albergues.map(publico),
        comites: r.comites.map(publico),
        zonas_seguras: r.zonas_seguras.map(publico),
      });
    }

    if (metodo === 'GET' && ruta === '/ruta') {
      if (!limitarRutas(ipDe(req))) throw new ErrorHttp(429, 'Demasiadas solicitudes de ruta. Espera un minuto.');
      const desde = leerCoordenada(params.get('desde'));
      const hasta = leerCoordenada(params.get('hasta'));
      if (!desde || !hasta) throw new ErrorHttp(400, 'desde y hasta deben ser "lat,lon" dentro de Ecuador');
      if (distanciaKm(desde.lat, desde.lon, hasta.lat, hasta.lon) > 300) throw new ErrorHttp(400, 'El punto está a más de 300 km');
      const modo = params.get('modo') === 'auto' ? 'auto' : 'pie';
      return json(res, 200, await rutas(desde, hasta, modo));
    }

    const enTesela = ruta.match(/^\/teselas\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.png$/);
    if (enTesela && metodo === 'GET') {
      const [z, x, y] = enTesela.slice(1).map(Number);
      const t = await teselas.obtener(z, x, y);
      if (!t) {
        res.writeHead(404, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end();
      }
      res.writeHead(200, {
        'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff', 'X-Tesela-Origen': t.origen,
      });
      return res.end(t.datos);
    }

    // ---- Botón de pánico ----
    if (metodo === 'POST' && ruta === '/sos') {
      if (!limitarSos(ipDe(req))) throw new ErrorHttp(429, 'Ya enviaste varias alertas. Si sigues en peligro, llama al 911.');
      const cuerpo = await leerCuerpo(req, LIMITE_CUERPO);
      const { paquete, error } = validarPaquete(cuerpo, { via: 'directo' });
      if (error) throw new ErrorHttp(400, error);
      const usuario = usuarioDe(req, secreto);
      const cerca = buscarCercanos(almacen.puntos(), { lat: paquete.lat, lon: paquete.lon, limite: 3, radioKm });
      const cercanos = [cerca.recomendado, ...cerca.albergues].filter(Boolean).slice(0, 3)
        .map((p) => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, km: p.distancia.km }));
      const nueva = almacen.guardarSos({ ...paquete, usuario_id: usuario?.sub ?? null, cercanos });
      return json(res, nueva ? 201 : 200, {
        id: paquete.id, recibida: true, duplicada: !nueva, estado: almacen.sos(paquete.id).estado,
        recomendado: publico(cerca.recomendado), motivo: cerca.motivo,
        mensaje: 'Alerta recibida. Ve al punto seguro si puedes hacerlo sin riesgo. Ante peligro inmediato llama al 911.',
      });
    }

    // Un celular que recibió alertas por la red mesh y ahora tiene internet las entrega todas juntas
    if (metodo === 'POST' && ruta === '/sos/relevo') {
      if (!limitarRelevo(ipDe(req))) throw new ErrorHttp(429, 'Demasiados relevos seguidos. Espera un minuto.');
      const cuerpo = await leerCuerpo(req, LIMITE_CUERPO);
      const paquetes = Array.isArray(cuerpo.paquetes) ? cuerpo.paquetes.slice(0, 50) : null;
      if (!paquetes) throw new ErrorHttp(400, 'Envía { "paquetes": [...] } (máximo 50)');
      const resultados = paquetes.map((entrada) => {
        const { paquete, error } = validarPaquete(entrada, { via: 'mesh' });
        if (error) return { id: String(entrada?.id ?? '').slice(0, 40), aceptado: false, error };
        const cerca = buscarCercanos(almacen.puntos(), { lat: paquete.lat, lon: paquete.lon, limite: 3, radioKm });
        const cercanos = [cerca.recomendado].filter(Boolean).map((p) => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, km: p.distancia.km }));
        const nueva = almacen.guardarSos({ ...paquete, cercanos });
        return { id: paquete.id, aceptado: true, duplicada: !nueva };
      });
      return json(res, 200, { resultados });
    }

    const enSos = ruta.match(/^\/sos\/([0-9a-f-]{36})$/i);
    // Quien envió la alerta puede ver si ya va la brigada (el id es un UUID imposible de adivinar)
    if (enSos && metodo === 'GET') {
      const s = almacen.sos(enSos[1].toLowerCase());
      if (!s) throw new ErrorHttp(404, 'No existe esa alerta');
      return json(res, 200, { id: s.id, estado: s.estado, nota: s.nota, recibido: s.recibido, actualizado: s.actualizado, cercanos: s.cercanos });
    }
    if (enSos && metodo === 'PATCH') {
      exigirOperador(req);
      const cuerpo = await leerCuerpo(req, LIMITE_CUERPO);
      if (!ESTADOS_SOS.includes(cuerpo.estado)) throw new ErrorHttp(400, `estado debe ser uno de: ${ESTADOS_SOS.join(', ')}`);
      if (!almacen.cambiarSos(enSos[1].toLowerCase(), cuerpo.estado, textoLimpio(cuerpo.nota, 200))) throw new ErrorHttp(404, 'No existe esa alerta');
      return json(res, 200, almacen.sos(enSos[1].toLowerCase()));
    }
    if (metodo === 'GET' && ruta === '/sos') {
      exigirOperador(req);
      return json(res, 200, { alertas: almacen.sosActivas() });
    }

    // ---- Operadores: corregir ubicaciones, marcar albergues llenos y agregar comités o zonas seguras ----
    if (metodo === 'POST' && ruta === '/puntos') {
      exigirOperador(req);
      const datos = validarPunto(await leerCuerpo(req, LIMITE_CUERPO));
      const id = `op-${crypto.randomUUID().slice(0, 13)}`;
      almacen.crearPunto({ ...datos, id, eventos: datos.eventos ?? ['otros'] });
      return json(res, 201, publico(almacen.punto(id)));
    }
    if (enPunto && metodo === 'PATCH') {
      exigirOperador(req);
      if (!almacen.punto(enPunto[1])) throw new ErrorHttp(404, 'No existe ese punto');
      const cambios = validarPunto(await leerCuerpo(req, LIMITE_CUERPO), true);
      if (!Object.keys(cambios).length) throw new ErrorHttp(400, 'No hay cambios válidos');
      almacen.actualizarPunto(enPunto[1], cambios);
      return json(res, 200, publico(almacen.punto(enPunto[1])));
    }
    if (metodo === 'POST' && ruta === '/importar') {
      const usuario = exigirOperador(req);
      if (usuario.rol !== 'ADMIN') throw new ErrorHttp(403, 'Solo un administrador puede importar capas');
      const cuerpo = await leerCuerpo(req, LIMITE_IMPORTACION);
      let lista;
      try {
        lista = leerImportacion(cuerpo);
      } catch (error) {
        throw new ErrorHttp(400, error instanceof SyntaxError ? 'El GeoJSON no es JSON válido' : error.message);
      }
      if (!lista.length) throw new ErrorHttp(400, 'No se encontró ningún punto válido dentro de Ecuador');
      const nuevos = almacen.importar(lista);
      return json(res, 200, { leidos: lista.length, nuevos, repetidos: lista.length - nuevos });
    }

    throw new ErrorHttp(404, 'Ruta no encontrada');
  }

  return async (req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return json(res, 400, { mensaje: 'URL no válida' });
    }
    if (!url.pathname.startsWith(PREFIJO)) return json(res, 404, { mensaje: 'Ruta no encontrada' });
    try {
      await atender(req, res, url);
    } catch (error) {
      if (error instanceof ErrorHttp) return json(res, error.estado, { mensaje: error.message });
      console.error('Error interno:', error);
      // No se muestran detalles internos al usuario
      return json(res, 500, { mensaje: 'Ocurrió un error en el servicio de puntos seguros' });
    }
    return undefined;
  };
}
