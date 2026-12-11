import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair, Download, House, LocateFixed, MapPin, Minus, Navigation, Plus, Route, ShieldCheck,
  Siren, TriangleAlert, Users, Wifi, WifiOff, X,
} from 'lucide-react';
import { api, leerSesion } from '../../api.js';
import Encabezado from '../../components/Encabezado.jsx';
import { borrarMapaGuardado, guardarZona, tamanoGuardado, teselasDeZona } from './capaTeselas.js';
import {
  CALIFICACIONES, CAPAS, MOTIVOS, NOMBRE_EVENTO_ACTIVO, PRECISION, calificacionDe, cargarPuntos, cercanosLocal, formatoKm, formatoMin, pedirRuta, sinTildes, sirveParaNino,
} from './datos.js';
import Mapa from './Mapa.jsx';
import PARROQUIAS from '../reportes/parroquias.json';
import PanelOperador from './PanelOperador.jsx';
import BotonSos, { MisAlertas } from './Sos.jsx';
import { alCambiarSos, leerAlertas, sincronizarSos } from './sos.js';
import './puntos.css';

const CALIFICACION = { apto: 'Apto', con_recomendaciones: 'Apto con recomendaciones' };
const NOMBRE_EVENTO = { inundacion: 'Inundación (El Niño)', volcan_cotopaxi: 'Volcán Cotopaxi', volcan_tungurahua: 'Volcán Tungurahua', otros: 'Otros eventos' };
const ESTADO = { activo: 'Disponible', lleno: 'Lleno', cerrado: 'Cerrado' };

// Pide la ubicación del celular (GPS)
const leerGps = () => new Promise((resolver, rechazar) => {
  if (!('geolocation' in navigator)) { rechazar(new Error('Este dispositivo no permite leer la ubicación.')); return; }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolver({ lat: coords.latitude, lon: coords.longitude, precision: Math.round(coords.accuracy) }),
    (e) => rechazar(new Error(e.code === e.PERMISSION_DENIED
      ? 'No diste permiso para usar tu ubicación. Toca el mapa donde estás.'
      : 'No se pudo leer tu ubicación. Toca el mapa donde estás.')),
    { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 },
  );
});

// Módulo 3 · Puntos seguros. Inspirado en el visor "Alístate Ecuador" de la SNGR: capas, filtros por
// provincia/cantón/parroquia, resumen y "¿Qué hay cerca de mí?". Funciona con y sin internet.
// desde: ubicación que llega del módulo 1 cuando hay riesgo alto; se busca el punto más cercano y la ruta
export default function PuntosSeguros({ modulo, desde }) {
  const esOperador = ['OPERADOR', 'ADMIN'].includes(leerSesion()?.usuario?.rol);
  const [vista, setVista] = useState('mapa');
  const [datos, setDatos] = useState({ puntos: [], cargando: true, error: '' });
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  const [capas, setCapas] = useState(() => Object.fromEntries(Object.keys(CAPAS).map((c) => [c, true])));
  const [filtro, setFiltro] = useState({ provincia: '', canton: '', parroquia: '', evento: '', texto: '' });
  const [ubicacion, setUbicacion] = useState(null);
  const [cerca, setCerca] = useState(null);
  const [seleccionado, setSeleccionado] = useState(null);
  const [ruta, setRuta] = useState(null);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [pedirToque, setPedirToque] = useState(false); // sin GPS: la persona toca el mapa donde está
  const [operacion, setOperacion] = useState(null); // operador: { tipo: 'mover' | 'nuevo', ... }
  const [alertas, setAlertas] = useState(leerAlertas);
  const [abiertas, setAbiertas] = useState({ capacidades: true, offline: false });
  const [calificaciones, setCalificaciones] = useState({ apto: true, con_recomendaciones: true, no_disponible: true });
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState(null);
  const mapa = useRef(null);

  const cargar = useCallback(async () => {
    try {
      const r = await cargarPuntos();
      setDatos({ puntos: r.puntos, fuente: r.fuente, descargado: r.descargado, desdeCelular: !r.enLinea, cargando: false, error: '' });
    } catch (e) {
      setDatos({ puntos: [], cargando: false, error: e.message });
    }
  }, []);

  useEffect(() => {
    cargar();
    const conectado = () => { setEnLinea(true); cargar(); sincronizarSos(); };
    const desconectado = () => setEnLinea(false);
    window.addEventListener('online', conectado);
    window.addEventListener('offline', desconectado);
    const quitar = alCambiarSos(() => setAlertas(leerAlertas()));
    sincronizarSos();
    const cada = setInterval(sincronizarSos, 30000); // revisa si la brigada ya va en camino
    return () => {
      window.removeEventListener('online', conectado);
      window.removeEventListener('offline', desconectado);
      quitar();
      clearInterval(cada);
    };
  }, [cargar]);

  // Catálogo provincia → cantón → parroquia sacado de los mismos datos (sirve sin conexión)
  const nino = useMemo(() => datos.puntos.filter(sirveParaNino), [datos.puntos]);

  const catalogo = useMemo(() => {
    const arbol = {};
    for (const p of nino) {
      if (!p.provincia) continue;
      arbol[p.provincia] ??= {};
      arbol[p.provincia][p.canton] ??= new Set();
      if (p.parroquia) arbol[p.provincia][p.canton].add(p.parroquia);
    }
    return arbol;
  }, [nino]);

  const filtrados = useMemo(() => {
    return nino.filter((p) => (!filtro.provincia || p.provincia === filtro.provincia)
      && (!filtro.canton || p.canton === filtro.canton)
      && (!filtro.parroquia || p.parroquia === filtro.parroquia));
  }, [nino, filtro]);

  const visibles = useMemo(() => filtrados.filter((p) => capas[p.tipo] && (p.tipo !== 'albergue' || calificaciones[calificacionDe(p)])),
    [filtrados, capas, calificaciones]);
  const conteo = useMemo(() => {
    const c = Object.fromEntries(Object.keys(CAPAS).map((t) => [t, 0]));
    const cal = Object.fromEntries(Object.keys(CALIFICACIONES).map((k) => [k, 0]));
    let personas = 0;
    for (const p of filtrados) {
      if (p.tipo in c) c[p.tipo] += 1;
      if (p.tipo !== 'albergue') continue;
      cal[calificacionDe(p)] += 1;
      if (p.estado !== 'cerrado') personas += p.personas ?? 0;
    }
    return { ...c, cal, personas };
  }, [filtrados]);

  // "Buscar": albergues y puntos por nombre/sector, y cualquier parroquia del país (aunque no tenga albergues)
  const buscar = () => {
    const texto = sinTildes(busqueda.trim());
    if (texto.length < 3) { setResultados(null); return; }
    const puntos = datos.puntos
      .filter((p) => sinTildes(`${p.nombre} ${p.sector ?? ''} ${p.direccion ?? ''} ${p.parroquia ?? ''}`).includes(texto))
      .slice(0, 5)
      .map((p) => ({ clave: p.id, punto: p, titulo: p.nombre, detalle: [p.parroquia, p.canton, p.provincia].filter(Boolean).join(' · '), lat: p.lat, lon: p.lon }));
    const lugares = PARROQUIAS
      .filter((q) => sinTildes(`${q.parroquia} ${q.canton}`).includes(texto))
      .slice(0, 4)
      .map((q) => ({ clave: `q-${q.cod}`, titulo: q.parroquia, detalle: `Parroquia · ${q.canton}, ${q.provincia}`, lat: q.lat, lon: q.lon }));
    const lista = [...lugares, ...puntos];
    setResultados(lista);
    if (lista.length === 1) irA(lista[0]);
  };
  const irA = (r) => {
    setResultados(null);
    if (r.punto) { elegir(r.punto); mapa.current?.centrar(r.lat, r.lon, 16); } else mapa.current?.centrar(r.lat, r.lon, 13);
  };

  const cambiarFiltro = (campo, valor) => {
    setFiltro((f) => {
      const nuevo = { ...f, [campo]: valor };
      if (campo === 'provincia') { nuevo.canton = ''; nuevo.parroquia = ''; }
      if (campo === 'canton') nuevo.parroquia = '';
      return nuevo;
    });
    if (['provincia', 'canton', 'parroquia'].includes(campo) && valor) {
      // Se acerca el mapa a lo elegido
      setTimeout(() => {
        const en = nino.filter((p) => (campo === 'provincia' ? p.provincia === valor
          : campo === 'canton' ? p.canton === valor && p.provincia === filtro.provincia : p.parroquia === valor && p.canton === filtro.canton));
        mapa.current?.ajustar(en.map((p) => [p.lat, p.lon]));
      }, 50);
    }
  };

  // "¿Qué hay cerca de mí?": el albergue de El Niño disponible más cercano
  const buscarDesde = useCallback(async (pos) => {
    setUbicacion(pos);
    setPedirToque(false);
    setRuta(null);
    // Se calcula en el celular con la lista descargada: igual con o sin conexión
    const r = cercanosLocal(nino, pos);
    setCerca(r);
    if (r.recomendado) {
      setSeleccionado(r.recomendado);
      mapa.current?.ajustar([[pos.lat, pos.lon], [r.recomendado.lat, r.recomendado.lon]]);
    } else {
      mapa.current?.centrar(pos.lat, pos.lon, 14);
    }
  }, [nino]);

  // Llegada desde el mapa de alertas: punto más cercano y ruta sin pedir el GPS otra vez
  const desdeUsado = useRef(null);
  useEffect(() => {
    if (!desde || datos.cargando || !nino.length || desdeUsado.current === desde) return;
    desdeUsado.current = desde;
    setVista('mapa');
    buscarDesde(desde);
    const destino = cercanosLocal(nino, desde).recomendado;
    if (!destino) return;
    setOcupado('ruta');
    pedirRuta(desde, destino)
      .then((r) => { setRuta({ ...r, destino }); mapa.current?.ajustar(r.coordenadas); })
      .catch(() => setAviso('No se pudo trazar la ruta; el punto más cercano está marcado en el mapa.'))
      .finally(() => setOcupado(''));
  }, [desde, datos.cargando, nino, buscarDesde]);

  const queHayCerca = async () => {
    setAviso('');
    setOcupado('gps');
    try {
      await buscarDesde(await leerGps());
    } catch (e) {
      setAviso(e.message);
      setPedirToque(true);
    } finally {
      setOcupado('');
    }
  };

  const comoLlegar = async (destino) => {
    if (!ubicacion) {
      setAviso('Primero toca "¿Qué hay cerca de mí?" para saber desde dónde sales.');
      return;
    }
    setOcupado('ruta');
    const r = await pedirRuta(ubicacion, destino);
    setRuta({ ...r, destino });
    mapa.current?.ajustar(r.coordenadas);
    setOcupado('');
  };

  const elegir = (p) => {
    setSeleccionado(p);
    if (ruta && ruta.destino.id !== p.id) setRuta(null);
  };

  // Clic en el mapa: ubicación manual, o acciones del operador
  const clicMapa = async (latlng) => {
    if (pedirToque) {
      buscarDesde({ lat: latlng.lat, lon: latlng.lng, precision: null, manual: true });
      return;
    }
    if (operacion?.tipo === 'mover') {
      try {
        const p = await api(`/puntos-seguros/puntos/${operacion.punto.id}`, { method: 'PATCH', body: { lat: latlng.lat, lon: latlng.lng } });
        setAviso(`Ubicación de "${p.nombre}" corregida.`);
        setSeleccionado(p);
        cargar();
      } catch (e) {
        setAviso(e.message);
      }
      setOperacion(null);
    } else if (operacion?.tipo === 'nuevo') {
      setOperacion({ ...operacion, lat: latlng.lat, lon: latlng.lng });
    }
  };

  const cambiarEstado = async (p, estado) => {
    try {
      const nuevo = await api(`/puntos-seguros/puntos/${p.id}`, { method: 'PATCH', body: { estado } });
      setSeleccionado(nuevo);
      cargar();
    } catch (e) {
      setAviso(e.message);
    }
  };

  const enviadas = alertas.filter((a) => !a.ajena);
  const textoMetrica = datos.cargando ? 'Cargando…' : `${conteo.albergue} albergues · ${conteo.personas.toLocaleString('es-EC')} personas`;

  return (
    <div className="ps">
      <Encabezado icono={modulo.icono} kicker={`MÓDULO ${modulo.numero}`} titulo={modulo.nombre} descripcion={modulo.descripcion} metrica={textoMetrica} />

      <div className="ps-barra">
        <div className={`acceso-pestanas ps-pestanas ${esOperador ? 'tres' : ''}`} role="tablist" aria-label="Puntos seguros">
          <button type="button" role="tab" aria-selected={vista === 'mapa'} className={vista === 'mapa' ? 'activa' : ''} onClick={() => setVista('mapa')}>
            <MapPin size={16} aria-hidden="true" /> Mapa
          </button>
          <button type="button" role="tab" aria-selected={vista === 'alertas'} className={vista === 'alertas' ? 'activa' : ''} onClick={() => setVista('alertas')}>
            <Siren size={16} aria-hidden="true" /> Mis alertas
            {enviadas.some((a) => a.estado === 'pendiente') && <span className="pestana-contador">!</span>}
          </button>
          {esOperador && (
            <button type="button" role="tab" aria-selected={vista === 'operador'} className={vista === 'operador' ? 'activa' : ''} onClick={() => setVista('operador')}>
              <ShieldCheck size={16} aria-hidden="true" /> Operador
            </button>
          )}
        </div>
        <span className={`conexion ${enLinea ? 'en-linea' : 'sin-linea'}`}>
          {enLinea ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
          {enLinea ? 'En línea' : 'Sin conexión: usando el mapa y la lista guardados'}
        </span>
      </div>

      {vista === 'alertas' && <MisAlertas alertas={enviadas} />}
      {vista === 'operador' && esOperador && <PanelOperador puntos={nino} />}

      {vista === 'mapa' && (
        <div className="ps-espacio">
          {/* Columna izquierda: resumen de la zona, como el visor de la SNGR */}
          <aside className="ps-lateral" aria-label="Resumen de la zona">
            <h2 className="ps-zona">{(filtro.parroquia || filtro.canton || filtro.provincia || 'Ecuador').toUpperCase()}</h2>
            <section className="ps-estados">
              <h3>Albergues</h3>
              {Object.entries(CALIFICACIONES).map(([clave, c]) => (
                <button key={clave} type="button" className={`ps-estado-fila ps-fila-${c.color} ${calificaciones[clave] ? 'activa' : ''}`}
                  aria-pressed={calificaciones[clave]} onClick={() => setCalificaciones((x) => ({ ...x, [clave]: !x[clave] }))}>
                  <span>{c.nombre}</span>
                  <strong>{conteo.cal[clave]}</strong>
                  <i aria-hidden="true" />
                </button>
              ))}
              <p className="ps-capacidad"><Users size={13} aria-hidden="true" /> <strong>{conteo.personas.toLocaleString('es-EC')}</strong> personas de capacidad</p>
            </section>
            <p className="ps-evento-activo"><span aria-hidden="true" />Evento: <strong>{NOMBRE_EVENTO_ACTIVO}</strong></p>
          </aside>

          <section className="ps-mapa-marco surface">
            <Mapa ref={mapa} puntos={visibles} ubicacion={ubicacion} seleccionado={seleccionado} ruta={ruta}
              alSeleccionar={elegir} alClicMapa={clicMapa} modoMover={pedirToque || Boolean(operacion)} />

            <div className="ps-controles-mapa">
              <button type="button" className="ps-boton-mapa" onClick={() => mapa.current?.verEcuador()} title="Ver todo Ecuador" aria-label="Ver todo Ecuador"><House size={17} /></button>
              <button type="button" className="ps-boton-mapa" onClick={queHayCerca} title="Mi ubicación" aria-label="Mi ubicación"><LocateFixed size={17} /></button>
            </div>

            {(pedirToque || operacion) && (
              <div className="ps-indicacion" role="status">
                <Crosshair size={16} aria-hidden="true" />
                {pedirToque && 'Toca el mapa en el lugar donde estás'}
                {operacion?.tipo === 'mover' && `Toca el mapa donde está "${operacion.punto.nombre}"`}
                {operacion?.tipo === 'nuevo' && !operacion.lat && 'Toca el mapa donde está el nuevo punto'}
                {operacion?.tipo === 'nuevo' && operacion.lat && 'Ubicación elegida. Completa los datos en el panel.'}
                <button type="button" onClick={() => { setPedirToque(false); setOperacion(null); }} aria-label="Cancelar"><X size={15} /></button>
              </div>
            )}

            <BotonSos ubicacion={ubicacion} alUbicar={setUbicacion} leerGps={leerGps} />

            <ul className="ps-leyenda" aria-label="Leyenda">
              <li><span className="ps-cuadro ps-fila-verde" />Albergue apto</li>
              <li><span className="ps-cuadro ps-fila-naranja" />Con recomendaciones</li>
              <li><span className="ps-cuadro ps-fila-rojo" />Lleno o cerrado</li>
              <li><span className="ps-linea-leyenda" />Ruta</li>
              <li><span className="ps-linea-leyenda recta" />Línea recta</li>
            </ul>
          </section>

          <aside className="ps-panel">
            <section className="surface ps-tarjeta ps-buscar">
              <div className="ps-buscar-cabeza">
                <label className="ps-etiqueta" htmlFor="ps-texto">Buscar lugar o albergue</label>
                <button type="button" className="ps-mi-ubicacion" onClick={queHayCerca} disabled={ocupado === 'gps'}>
                  <LocateFixed size={14} aria-hidden="true" /> Mi ubicación
                </button>
              </div>
              <form className="ps-buscar-fila" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
                <input id="ps-texto" type="search" placeholder="Ej. Toacaso, coliseo, Machachi" value={busqueda}
                  onChange={(e) => { setBusqueda(e.target.value); setResultados(null); }} autoComplete="off" />
                <button type="submit" className="ps-buscar-boton">Buscar</button>
              </form>
              <small className="ps-ayuda">Escribe una parroquia, un sector o el nombre del albergue.</small>
              {resultados && (
                <ul className="ps-resultados">
                  {resultados.length === 0 && <li className="ps-sin-resultados">No encontramos ese lugar.</li>}
                  {resultados.map((r) => (
                    <li key={r.clave}>
                      <button type="button" onClick={() => irA(r)}>
                        {r.punto ? <span className={`ps-punto-leyenda ps-color-${CAPAS[r.punto.tipo]?.color}`} /> : <MapPin size={13} aria-hidden="true" />}
                        <span>{r.titulo}<small>{r.detalle}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" className="ps-cerca" onClick={queHayCerca} disabled={ocupado === 'gps' || datos.cargando}>
                <LocateFixed size={18} aria-hidden="true" />
                {ocupado === 'gps' ? 'Buscando tu ubicación…' : '¿Qué hay cerca de mí?'}
              </button>
              {aviso && <p className="ps-aviso" role="alert">{aviso}</p>}
            </section>

            <div className="ps-filtros">
              <select aria-label="Provincia" value={filtro.provincia} onChange={(e) => cambiarFiltro('provincia', e.target.value)}>
                <option value="">Provincia</option>
                {Object.keys(catalogo).sort().map((p) => <option key={p}>{p}</option>)}
              </select>
              <select aria-label="Cantón" value={filtro.canton} onChange={(e) => cambiarFiltro('canton', e.target.value)} disabled={!filtro.provincia}>
                <option value="">Cantón</option>
                {filtro.provincia && Object.keys(catalogo[filtro.provincia] ?? {}).sort().map((c) => <option key={c}>{c}</option>)}
              </select>
              <select aria-label="Parroquia" value={filtro.parroquia} onChange={(e) => cambiarFiltro('parroquia', e.target.value)} disabled={!filtro.canton}>
                <option value="">Parroquia</option>
                {filtro.canton && [...(catalogo[filtro.provincia]?.[filtro.canton] ?? [])].sort().map((q) => <option key={q}>{q}</option>)}
              </select>
            </div>
            {filtro.provincia && (
              <button type="button" className="enlace ps-limpiar" onClick={() => { setFiltro({ provincia: '', canton: '', parroquia: '', evento: '', texto: '' }); mapa.current?.verEcuador(); }}>
                Quitar filtros
              </button>
            )}

            <section className="surface ps-tarjeta">
              <span className="ps-kicker-gris">ALBERGUES PARA EL FENÓMENO EL NIÑO</span>
              <div className="ps-resumen">
                <span className="ps-resumen-titulo"><strong>Total</strong><small>{filtrados.length.toLocaleString('es-EC')}</small></span>
                <span><strong>{conteo.cal.apto}</strong><small>Aptos</small></span>
                <span><strong>{conteo.cal.con_recomendaciones}</strong><small>Con recomend.</small></span>
                <span className="ps-resumen-destacado"><strong>{conteo.personas.toLocaleString('es-EC')}</strong><small>Personas</small></span>
              </div>
            </section>

            {cerca && (
              <section className="surface ps-tarjeta ps-recomendado" aria-live="polite">
                <div className="ps-tarjeta-cabeza">
                  <span className="ps-kicker">TU PUNTO SEGURO</span>
                  <button type="button" className="ps-cerrar" onClick={() => { setCerca(null); setRuta(null); }} aria-label="Cerrar"><X size={15} /></button>
                </div>
                {cerca.recomendado ? (
                  <>
                    <FichaCorta p={cerca.recomendado} />
                    <p className={`ps-motivo ${cerca.motivo === 'albergue' ? '' : 'ps-motivo-comunidad'}`}>{MOTIVOS[cerca.motivo]}</p>
                    <div className="ps-acciones">
                      <button type="button" className="button button-primary ps-boton" onClick={() => comoLlegar(cerca.recomendado)} disabled={ocupado === 'ruta'}>
                        <Route size={16} aria-hidden="true" /> {ocupado === 'ruta' ? 'Calculando…' : 'Cómo llegar'}
                      </button>
                      <a className="button button-secondary ps-boton" href="tel:911"><TriangleAlert size={16} aria-hidden="true" /> Llamar al 911</a>
                    </div>
                    {[...cerca.albergues, ...cerca.zonas].filter((p) => p.id !== cerca.recomendado.id).length > 0 && (
                      <details className="ps-otros">
                        <summary>Otras opciones cercanas</summary>
                        <ul>
                          {[...cerca.albergues, ...cerca.zonas].filter((p) => p.id !== cerca.recomendado.id).slice(0, 6).map((p) => (
                            <li key={p.id}>
                              <button type="button" onClick={() => { elegir(p); mapa.current?.centrar(p.lat, p.lon, 15); }}>
                                <span className={`ps-punto-leyenda ps-color-${CAPAS[p.tipo]?.color}`} />
                                <span>{p.nombre}<small>{CAPAS[p.tipo]?.corto} · {formatoKm(p.distancia.km)}</small></span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </>
                ) : (
                  <p className="ps-motivo ps-motivo-comunidad">No hay albergues registrados cerca. Busca una zona alta lejos de ríos y quebradas y llama al 911.</p>
                )}
              </section>
            )}

            {ruta && (
              <section className="surface ps-tarjeta ps-ruta-tarjeta">
                <div className="ps-tarjeta-cabeza">
                  <span className="ps-kicker">{ruta.tipo === 'calles' ? 'RUTA A PIE POR CALLES' : 'DIRECCIÓN EN LÍNEA RECTA'}</span>
                  <button type="button" className="ps-cerrar" onClick={() => setRuta(null)} aria-label="Quitar ruta"><X size={15} /></button>
                </div>
                <div className="ps-ruta-datos">
                  <span><strong>{formatoKm(ruta.distancia_km)}</strong><small>distancia</small></span>
                  <span><strong>{formatoMin(ruta.minutos)}</strong><small>a pie</small></span>
                  {ruta.hacia && <span><strong className="ps-rumbo"><Navigation size={15} aria-hidden="true" /> {ruta.hacia}</strong><small>dirección</small></span>}
                </div>
                {ruta.tipo !== 'calles' && (
                  <p className="ps-nota">Sin conexión no se pueden calcular las calles. La línea punteada marca la dirección; sigue caminos conocidos.</p>
                )}
                <ol className="ps-pasos">{ruta.pasos.map((paso, i) => <li key={i}>{paso}</li>)}</ol>
              </section>
            )}

            {seleccionado && seleccionado.id !== cerca?.recomendado?.id && (
              <section className="surface ps-tarjeta">
                <div className="ps-tarjeta-cabeza">
                  <span className="ps-kicker">{CAPAS[seleccionado.tipo]?.nombre.toUpperCase()}</span>
                  <button type="button" className="ps-cerrar" onClick={() => setSeleccionado(null)} aria-label="Cerrar"><X size={15} /></button>
                </div>
                <FichaCorta p={seleccionado} />
                <Detalle p={seleccionado} />
                <div className="ps-acciones">
                  <button type="button" className="button button-primary ps-boton" onClick={() => comoLlegar(seleccionado)} disabled={ocupado === 'ruta'}>
                    <Route size={16} aria-hidden="true" /> Cómo llegar
                  </button>
                </div>
              </section>
            )}
            {seleccionado && seleccionado.id === cerca?.recomendado?.id && <section className="surface ps-tarjeta"><Detalle p={seleccionado} /></section>}


            {[['capacidades', 'Capacidades institucionales']].map(([grupo, titulo]) => (
              <Acordeon key={grupo} titulo={titulo} abierto={abiertas[grupo]} alCambiar={() => setAbiertas((a) => ({ ...a, [grupo]: !a[grupo] }))}>
                <ul className="ps-capas">
                  {Object.entries(CAPAS).filter(([, c]) => c.grupo === grupo).map(([tipo, c]) => (
                    <li key={tipo}>
                      <button type="button" className={`ps-capa ps-capa-${c.color} ${capas[tipo] ? 'activa' : ''}`} aria-pressed={capas[tipo]}
                        onClick={() => setCapas((x) => ({ ...x, [tipo]: !x[tipo] }))}>
                        <IconoCapa tipo={tipo} />
                        <span className="ps-capa-nombre">{c.nombre}</span>
                        <span className="ps-capa-cuenta">{conteo[tipo]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Acordeon>
            ))}

            {esOperador && (
              <section className="surface ps-tarjeta ps-operador">
                <span className="ps-kicker">HERRAMIENTAS DEL OPERADOR</span>
                {seleccionado && (
                  <div className="ps-operador-fila">
                    <button type="button" className="button button-secondary ps-boton" onClick={() => setOperacion({ tipo: 'mover', punto: seleccionado })}>
                      <Crosshair size={15} aria-hidden="true" /> Corregir ubicación
                    </button>
                    <select aria-label="Estado del punto" value={seleccionado.estado} onChange={(e) => cambiarEstado(seleccionado, e.target.value)}>
                      {Object.entries(ESTADO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </div>
                )}
                {!seleccionado && <p className="ps-nota">Toca un albergue en el mapa para corregir su ubicación o marcarlo como lleno o cerrado.</p>}
              </section>
            )}

            <Acordeon titulo="Mapa sin conexión" abierto={abiertas.offline} alCambiar={() => setAbiertas((a) => ({ ...a, offline: !a.offline }))}>
              <MapaSinConexion mapa={mapa} />
            </Acordeon>

            <p className="ps-fuente">
              {datos.fuente?.fuente ?? 'SNGR'} · corte {datos.fuente?.corte ?? '2016'}.
              {' '}Las ubicaciones marcadas como aproximadas son el centro de la parroquia, no la puerta del edificio: confirma con tu GAD o con el 911.
              {datos.desdeCelular && ` Lista guardada en este celular el ${new Date(datos.descargado).toLocaleDateString('es-EC')}.`}
            </p>
            {datos.error && <p className="ps-aviso" role="alert">{datos.error}</p>}
          </aside>
        </div>
      )}
    </div>
  );
}

// Ícono de cada capa en los botones del panel
const ICONOS_CAPA = { albergue: House };
function IconoCapa({ tipo }) {
  const Icono = ICONOS_CAPA[tipo] ?? MapPin;
  return <span className={`ps-capa-icono ps-icono-${CAPAS[tipo]?.color}`}><Icono size={15} aria-hidden="true" /></span>;
}

function FichaCorta({ p }) {
  const capa = CAPAS[p.tipo];
  return (
    <div className="ps-ficha">
      <span className={`ps-ficha-icono ps-color-${capa?.color}`}><MapPin size={18} aria-hidden="true" /></span>
      <span className="ps-ficha-texto">
        <strong>{p.nombre}</strong>
        <small>{[p.parroquia, p.canton, p.provincia].filter(Boolean).join(' · ')}</small>
        {p.distancia && (
          <small className="ps-distancia">
            {formatoKm(p.distancia.km)} al {p.distancia.hacia}
            {p.distancia.minutos_a_pie !== undefined && ` · ~${formatoMin(p.distancia.minutos_a_pie)} a pie`}
          </small>
        )}
      </span>
      {p.estado && p.estado !== 'activo' && <span className={`ps-estado ps-estado-${p.estado}`}>{ESTADO[p.estado]}</span>}
    </div>
  );
}

function Detalle({ p }) {
  const precision = PRECISION[p.precision] ?? PRECISION.parroquia;
  return (
    <dl className="ps-detalle">
      {(p.sector || p.direccion) && <><dt>Dirección</dt><dd>{[p.sector, p.direccion].filter(Boolean).join(' · ')}</dd></>}
      {p.personas != null && <><dt>Capacidad</dt><dd>{p.personas} personas{p.familias ? ` · ${p.familias} familias` : ''}</dd></>}
      {p.calificacion && <><dt>Calificación</dt><dd>{CALIFICACION[p.calificacion] ?? p.calificacion}</dd></>}
      {p.tipo === 'albergue' && <><dt>Sirve para</dt><dd>{p.eventos.map((e) => NOMBRE_EVENTO[e]).join(', ')}</dd></>}
      <dt>Ubicación</dt>
      <dd className={precision.exacta ? 'ps-exacta' : 'ps-aproximada'}>{precision.texto}</dd>
    </dl>
  );
}

function Acordeon({ titulo, abierto, alCambiar, children }) {
  return (
    <section className={`surface ps-acordeon ${abierto ? 'abierto' : ''}`}>
      <button type="button" className="ps-acordeon-cabeza" aria-expanded={abierto} onClick={alCambiar}>
        <span>{titulo}</span>{abierto ? <Minus size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
      </button>
      {abierto && <div className="ps-acordeon-cuerpo">{children}</div>}
    </section>
  );
}

function MapaSinConexion({ mapa }) {
  const [guardadas, setGuardadas] = useState(null);
  const [avance, setAvance] = useState(null);
  const [mensaje, setMensaje] = useState('');
  useEffect(() => { tamanoGuardado().then(setGuardadas); }, []);

  const guardar = async () => {
    setMensaje('');
    const limites = mapa.current?.limites();
    const zoom = mapa.current?.zoom();
    if (!limites) return;
    if (zoom < 10) { setMensaje('Acerca el mapa a tu ciudad o parroquia (más zoom) antes de guardar.'); return; }
    const lista = teselasDeZona(limites, zoom, 3);
    if (!lista) { setMensaje('La zona es muy grande. Acerca un poco más el mapa.'); return; }
    try {
      const r = await guardarZona(lista, (h, t) => setAvance({ h, t }));
      setMensaje(r.fallidas ? `Se guardaron ${r.guardadas} partes del mapa; ${r.fallidas} no se pudieron bajar.` : 'Listo: esta zona se verá aunque no tengas internet.');
    } catch (e) {
      setMensaje(e.message);
    }
    setAvance(null);
    setGuardadas(await tamanoGuardado());
  };

  return (
    <div className="ps-offline">
      <p>Guarda el mapa de tu zona ahora, con internet. Si la señal se cae durante una emergencia, el mapa, los albergues y la dirección al más cercano seguirán funcionando.</p>
      <button type="button" className="button button-primary ps-boton" onClick={guardar} disabled={Boolean(avance)}>
        <Download size={16} aria-hidden="true" /> {avance ? `Guardando ${avance.h}/${avance.t}…` : 'Guardar el mapa de esta zona'}
      </button>
      {avance && <progress max={avance.t} value={avance.h} />}
      {mensaje && <p className="ps-nota" role="status">{mensaje}</p>}
      {guardadas > 0 && (
        <p className="ps-nota">
          {guardadas} partes del mapa guardadas en este celular.{' '}
          <button type="button" className="enlace" onClick={async () => { await borrarMapaGuardado(); setGuardadas(0); }}>Borrar</button>
        </p>
      )}
    </div>
  );
}
