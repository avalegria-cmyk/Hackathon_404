import { useCallback, useEffect, useMemo, useState } from 'react';
import { CloudRain, Crosshair, LoaderCircle, MapPin, Navigation, RadioTower, RefreshCw, Search, Siren, Waves, X } from 'lucide-react';
import { api } from '../../api.js';
import Encabezado from '../../components/Encabezado.jsx';
import { PARROQUIAS, leerGps } from '../reportes/ubicacion.js';
import MapaRiesgo from './MapaRiesgo.jsx';
import { NIVEL, nombreZona } from './zonas.js';
import './alertas.css';

const REFRESCAR_CADA = 2 * 60 * 1000; // el servicio recalcula cada 2 minutos
const FUENTES = { lluvia: 'Lluvia', caudal: 'Caudal de ríos', reportes: 'Reportes ciudadanos' };

// Comparación sin tildes ni mayúsculas: "luz de amer" encuentra "Luz de América"
const normalizar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ZOOM_CERCA = 13; // se ven las calles y el río más cercano

const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) : '—');

// Módulo 1 · Alerta temprana por crecida de ríos. Público: no pide cuenta
// alIrPuntoSeguro(ubicacion): abre el módulo 3 con la ruta al punto seguro más cercano
export default function Alertas({ modulo, alIrPuntoSeguro }) {
  const [riesgo, setRiesgo] = useState(null);
  const [error, setError] = useState('');
  const [capas, setCapas] = useState(null);
  const [ubicacion, setUbicacion] = useState(null); // { lat, lon, precision, origen }
  const [miZona, setMiZona] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [errorGps, setErrorGps] = useState('');
  const [enfocar, setEnfocar] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [nodo, setNodo] = useState(null);

  const cargarRiesgo = useCallback(() => api('/alertas/riesgo').then(
    (datos) => { setRiesgo(datos); setError(''); },
    (e) => setError(e.message),
  ), []);

  useEffect(() => {
    Promise.all([api('/alertas/capas/cuencas'), api('/alertas/capas/rios')])
      .then(([cuencas, rios]) => setCapas({ cuencas, rios }), (e) => setError(e.message));
    cargarRiesgo();
    const intervalo = setInterval(cargarRiesgo, REFRESCAR_CADA);
    return () => clearInterval(intervalo);
  }, [cargarRiesgo]);

  // Riesgo en mi zona: se vuelve a consultar cuando cambia la ubicación o llega un cálculo nuevo
  useEffect(() => {
    if (!ubicacion) return;
    api(`/alertas/mi-zona?lat=${ubicacion.lat.toFixed(5)}&lon=${ubicacion.lon.toFixed(5)}`)
      .then(setMiZona, (e) => setMiZona({ error: e.message }));
  }, [ubicacion, riesgo?.calculado]);

    // La estación ESP32 envía cada 10 s; si todavía no mandó nada, el mapa sigue sin ella
  useEffect(() => {
    const leer = () => api('/alertas/nodo').then(setNodo, () => setNodo(null));
    leer();
    const intervalo = setInterval(leer, 5000);
    return () => clearInterval(intervalo);
  }, []);

  // Hoy la ubicación sale del GPS del celular o del navegador. Cuando el ESP32 esté vinculado, su GPS va primero
  const ubicarme = async () => {
    setBuscando(true);
    setErrorGps('');
    try {
      const gps = await leerGps();
      setUbicacion({ ...gps, origen: 'GPS de este dispositivo' });
      setEnfocar({ lat: gps.lat, lon: gps.lon, zoom: ZOOM_CERCA });
    } catch (e) {
      setErrorGps(e.message.replace(' Elige la parroquia abajo.', ''));
    } finally {
      setBuscando(false);
    }
  };

  //Riesgo en el lugar de estacion
  const verEstacion = () => {
    setUbicacion({
      lat: nodo.lat, lon: nodo.lon, precision: null,
      origen: nodo.modo === 'real' ? 'GPS de la estación ESP32' : 'estación ESP32 (ubicación fija, sin señal GPS)',
    });
    setMiZona(null);
    setEnfocar({ lat: nodo.lat, lon: nodo.lon, zoom: ZOOM_CERCA });
  };

  const enRiesgo = useMemo(() => {
    if (!riesgo) return [];
    return Object.entries(riesgo.cuencas)
      .filter(([, c]) => c.nivel !== 'bajo')
      .sort(([, a], [, b]) => (a.nivel === b.nivel ? (b.lluvia_arriba_mm ?? 0) - (a.lluvia_arriba_mm ?? 0) : a.nivel === 'alto' ? -1 : 1));
  }, [riesgo]);

  // Buscador: localidades (parroquias) que coinciden mientras se escribe, con el nivel de su cuenca
  const cuencaDeParroquia = useMemo(() => {
    const mapa = {};
    Object.entries(riesgo?.cuencas ?? {}).forEach(([cid, c]) => c.parroquias.forEach((cod) => { mapa[cod] = c; }));
    return mapa;
  }, [riesgo]);
  const coincidencias = useMemo(() => {
    const q = normalizar(busqueda.trim());
    if (q.length < 2) return [];
    return PARROQUIAS
      .filter((p) => normalizar(`${p.parroquia} ${p.canton}`).includes(q))
      .sort((a, b) => normalizar(a.parroquia).indexOf(q) - normalizar(b.parroquia).indexOf(q))
      .slice(0, 20);
  }, [busqueda]);

  // Al elegir una localidad se revisa el riesgo en ese punto, igual que con el GPS
  const verLocalidad = (p) => {
    setUbicacion({ lat: p.lat, lon: p.lon, precision: null, origen: `búsqueda de ${p.parroquia} (${p.canton})` });
    setMiZona(null);
    setEnfocar({ lat: p.lat, lon: p.lon, zoom: ZOOM_CERCA, cod: p.cod });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const verZona = (cid) => {
    const f = capas?.cuencas.features.find((x) => String(x.properties.id) === cid);
    if (f) setEnfocar({ cuenca: cid, feature: f });
  };

  return (
    <>
      <Encabezado icono={modulo.icono} titulo={modulo.nombre} />

      {nodo && nodo.nivel !== 'bajo' && (
        <section className={`mi-zona surface nivel-${nodo.nivel}`} role="alert">
          <div className="mi-zona-fila">
            <span className="mi-zona-icono"><Siren size={22} aria-hidden="true" /></span>
            <div>
              <p className="mi-zona-nivel">{NIVEL[nodo.nivel].nombre} · Estación comunitaria</p>
              <ul className="mi-zona-motivos">{nodo.motivos.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
            <div className="mi-zona-botones">
              <button type="button" className="button button-secondary" onClick={verEstacion}>
                <RadioTower size={16} aria-hidden="true" /> Ver la estación
              </button>
            </div>
          </div>
        </section>
      )}
      
      <section className={`mi-zona surface nivel-${miZona?.nivel ?? 'ninguno'}`} aria-live="polite">
        {!ubicacion && (
          <div className="mi-zona-fila">
            <span className="mi-zona-icono"><MapPin size={22} aria-hidden="true" /></span>
            <div>
              <h2>¿Hay riesgo de crecida donde estás?</h2>
              <p>Usa tu ubicación para ver el riesgo de tu zona y si una crecida viene desde aguas arriba.</p>
              {errorGps && <p className="alertas-error">{errorGps}</p>}
            </div>
            <button type="button" className="button button-primary" onClick={ubicarme} disabled={buscando}>
              {buscando ? <LoaderCircle size={17} className="girando" aria-hidden="true" /> : <Crosshair size={17} aria-hidden="true" />}
              {buscando ? 'Buscando…' : 'Usar mi ubicación'}
            </button>
          </div>
        )}
        {ubicacion && !miZona && <p className="mi-zona-cargando"><LoaderCircle size={17} className="girando" aria-hidden="true" /> Revisando tu zona…</p>}
        {miZona?.error && (
          <div className="mi-zona-fila">
            <span className="mi-zona-icono"><MapPin size={22} aria-hidden="true" /></span>
            <div><h2>No pudimos revisar tu zona</h2><p>{miZona.error}</p></div>
            <button type="button" className="button button-secondary" onClick={ubicarme}>Reintentar</button>
          </div>
        )}
        {miZona && !miZona.error && (
          <div className="mi-zona-fila">
            <span className="mi-zona-icono">{miZona.nivel === 'bajo' ? <MapPin size={22} aria-hidden="true" /> : <Siren size={22} aria-hidden="true" />}</span>
            <div>
              <p className="mi-zona-nivel">{NIVEL[miZona.nivel].nombre} · {nombreZona(miZona.parroquias, miZona.centro)}</p>
              <h2>{miZona.aviso}</h2>
              {miZona.motivos.length > 0 && <ul className="mi-zona-motivos">{miZona.motivos.map((m) => <li key={m}>{m}</li>)}</ul>}
              <p className="mi-zona-origen">Ubicación: {ubicacion.origen}{ubicacion.precision != null && ` (±${ubicacion.precision} m)`}</p>
            </div>
            <div className="mi-zona-botones">
              {miZona.nivel === 'alto' && alIrPuntoSeguro && (
                <button type="button" className="button button-primary boton-punto-seguro"
                  onClick={() => alIrPuntoSeguro({ lat: ubicacion.lat, lon: ubicacion.lon, precision: ubicacion.precision })}>
                  <Navigation size={16} aria-hidden="true" /> Ir al punto seguro más cercano
                </button>
              )}
              <button type="button" className="button button-secondary" onClick={ubicarme} disabled={buscando}>
                <RefreshCw size={16} aria-hidden="true" /> Actualizar
              </button>
            </div>
          </div>
        )}
      </section>

      {nodo && (
        <button type="button" className="button button-secondary" onClick={verEstacion}>
          <RadioTower size={17} aria-hidden="true" /> Ver la estación
        </button>
      )}

      {error && <p className="alertas-error surface">{error}</p>}

      <div className="alertas-resumen">
        {Object.entries(NIVEL).map(([id, n]) => (
          <span key={id} className="alertas-contador" style={{ '--nivel': n.color }}>
            <b>{riesgo?.resumen[id] ?? '—'}</b> {id === 'bajo' ? 'zonas sin riesgo' : `zonas en ${n.nombre.toLowerCase()}`}
          </span>
        ))}
        <span className="alertas-actualizado">
          {riesgo ? `Actualizado ${hora(riesgo.calculado)}` : 'Cargando…'}
          {riesgo && Object.entries(riesgo.fuentes).filter(([, f]) => f.estado !== 'ok').map(([id]) => (
            <em key={id}> · sin {FUENTES[id].toLowerCase()}</em>
          ))}
        </span>
      </div>

      <div className="alertas-cuerpo">
        <div className="alertas-mapa surface">
          <MapaRiesgo capas={capas} riesgo={riesgo} ubicacion={ubicacion} enfocar={enfocar} nodo={nodo}/>
          <div className="alertas-leyenda" aria-hidden="true">
            {Object.entries(NIVEL).map(([id, n]) => <span key={id}><i style={{ background: n.color }} />{n.nombre}</span>)}
            <span><i className="leyenda-rio" />Río</span>
            <span><i className="leyenda-reporte" />Reporte ciudadano</span>
          </div>
        </div>

        <aside className="alertas-lista surface" aria-label="Zonas en riesgo">
          <h2>Zonas en riesgo</h2>
          <label className="alertas-buscar">
            <Search size={15} aria-hidden="true" />
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Busca tu parroquia o cantón" aria-label="Buscar localidad" />
            {busqueda && <button type="button" onClick={() => setBusqueda('')} aria-label="Borrar búsqueda"><X size={14} /></button>}
          </label>
          {busqueda.trim().length >= 2 ? (
            <ul>
              {!coincidencias.length && <li className="alertas-vacio">No encontramos «{busqueda}».</li>}
              {coincidencias.map((p) => {
                const nivel = cuencaDeParroquia[p.cod]?.nivel ?? 'bajo';
                return (
                  <li key={p.cod}>
                    <button type="button" onClick={() => verLocalidad(p)} className={enfocar?.cod === p.cod ? 'activa' : ''}>
                      <span className="zona-nivel" style={{ background: NIVEL[nivel].color }} />
                      <span>
                        <strong>{p.parroquia}</strong>
                        <small>{p.canton}, {p.provincia} · zona en {NIVEL[nivel].nombre.toLowerCase()}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
          <>
          {!riesgo && <p className="alertas-vacio">Calculando…</p>}
          {riesgo && !enRiesgo.length && <p className="alertas-vacio">No hay zonas en riesgo ahora.</p>}
          <ul>
            {enRiesgo.map(([cid, c]) => (
              <li key={cid}>
                <button type="button" onClick={() => verZona(cid)} className={enfocar?.cuenca === cid ? 'activa' : ''}>
                  <span className="zona-nivel" style={{ background: NIVEL[c.nivel].color }} />
                  <span>
                    <strong>{nombreZona(c.parroquias, c.centro)}</strong>
                    <small>
                      {c.lluvia_arriba_mm != null && <><CloudRain size={12} aria-hidden="true" /> {c.lluvia_arriba_mm} mm</>}
                      {c.razon_caudal != null && <> · <Waves size={12} aria-hidden="true" /> {c.razon_caudal}× lo normal</>}
                      {c.reportes > 0 && <> · {c.reportes} reporte(s)</>}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          </>
          )}
        </aside>
      </div>

      <p className="alertas-fuentes">
        Lluvia y caudal: Open-Meteo y GloFAS (Copernicus). Ríos y cuencas: HydroSHEDS. Mapa: © colaboradores de OpenStreetMap.
      </p>
    </>
  );
}
