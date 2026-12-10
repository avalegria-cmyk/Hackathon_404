import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { ExternalLink, LocateFixed, Navigation, X } from 'lucide-react';
import { tramitesApi } from './api.js';
import { useCarga } from './useCarga.js';
import { useUbicacion } from './useUbicacion.js';
import { SANTO_DOMINGO, TIPOS_INSTITUCION, distanciaKm, enlaceGoogleMaps } from './utilidades.js';
import { Cargando, ErrorCaja } from './Comunes.jsx';

// Los colores van en clases CSS: la política de seguridad de Nginx no permite estilos en línea
const pin = (tipo, letra) =>
  L.divIcon({
    className: '',
    html: `<div class="tr-pin tr-tipo-${TIPOS_INSTITUCION.includes(tipo) ? tipo : 'otro'}"><span>${letra}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
const pinYo = L.divIcon({ className: '', html: '<div class="tr-pin-yo"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
const inicial = (i) => (i.siglas ?? i.nombre).charAt(0).toUpperCase().replace(/[^A-ZÁÉÍÓÚÑ0-9]/g, '•');

// Ruta por calles con el servidor público de OSRM (OpenStreetMap)
async function calcularRuta(o, d) {
  const url = `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=full&geometries=geojson`;
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error('Servidor de rutas no disponible');
  const r = (await respuesta.json()).routes?.[0];
  if (!r) throw new Error('No se encontró ruta');
  return {
    puntos: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    km: Math.round(r.distance / 100) / 10,
    min: Math.round(r.duration / 60),
  };
}

function Encuadre({ puntos }) {
  const mapa = useMap();
  useEffect(() => {
    if (puntos.length > 1) mapa.fitBounds(L.latLngBounds(puntos), { padding: [40, 40] });
  }, [mapa, puntos]);
  return null;
}

export default function Mapa({ institucion, origen }) {
  const [tramite, setTramite] = useState('');
  const tramites = useCarga(() => tramitesApi.catalogo(), []);
  const insts = useCarga(() => tramitesApi.instituciones(tramite || undefined), [tramite]);
  const { ubicacion, pedir, cargando } = useUbicacion(origen);
  const [destino, setDestino] = useState(null);
  const [ruta, setRuta] = useState(null);
  const [errorRuta, setErrorRuta] = useState('');
  const [sinConexion, setSinConexion] = useState(() => !navigator.onLine);

  useEffect(() => {
    const actualizar = () => setSinConexion(!navigator.onLine);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);

  // Si viene del asistente, abre directamente la oficina elegida
  useEffect(() => {
    if (institucion && insts.datos && !destino) setDestino(insts.datos.find((i) => i.slug === institucion) ?? null);
  }, [institucion, insts.datos, destino]);

  useEffect(() => {
    setRuta(null);
    setErrorRuta('');
    if (destino?.lat == null || destino?.lng == null || !ubicacion) return;
    let vigente = true;
    calcularRuta(ubicacion, { lat: destino.lat, lng: destino.lng }).then(
      (r) => vigente && setRuta(r),
      (e) => vigente && setErrorRuta(e.message),
    );
    return () => {
      vigente = false;
    };
  }, [destino, ubicacion]);

  const fisicas = useMemo(() => (insts.datos ?? []).filter((i) => !i.enLinea && i.lat != null && i.lng != null), [insts.datos]);
  const enLinea = (insts.datos ?? []).filter((i) => i.enLinea);
  const ordenadas = useMemo(
    () =>
      ubicacion
        ? fisicas.map((i) => ({ ...i, distanciaKm: distanciaKm(ubicacion.lat, ubicacion.lng, i.lat, i.lng) })).sort((a, b) => a.distanciaKm - b.distanciaKm)
        : fisicas,
    [fisicas, ubicacion],
  );

  return (
    <>
      {sinConexion && (
        <p role="status" className="alert error">
          Sin conexión: se usan los datos guardados. El mapa base y las rutas por calles necesitan internet.
        </p>
      )}

      <div className="tr-fila tr-filtros">
        <label className="field tr-selector">
          <span className="oculto">Filtrar por trámite</span>
          <select value={tramite} onChange={(e) => { setTramite(e.target.value); setDestino(null); }}>
            <option value="">Todas las instituciones</option>
            {tramites.datos?.map((t) => <option key={t.slug} value={t.slug}>{t.nombre}</option>)}
          </select>
        </label>
        <button type="button" className="button button-primary" onClick={pedir}>
          <LocateFixed aria-hidden="true" size={16} /> {cargando ? 'Buscando…' : 'Mi ubicación'}
        </button>
        <div className="tr-leyenda">
          {TIPOS_INSTITUCION.map((tipo) => (
            <span key={tipo}><span className={`tr-punto tr-tipo-${tipo}`} /> {tipo}</span>
          ))}
        </div>
      </div>

      <ErrorCaja error={insts.error} />
      <div className="tr-mapa-layout">
        <div className="surface tr-mapa">
          <MapContainer center={[SANTO_DOMINGO.lat, SANTO_DOMINGO.lng]} zoom={14} className="tr-mapa-lienzo">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {fisicas.map((i) => (
              <Marker key={i.slug} position={[i.lat, i.lng]} icon={pin(i.tipo, inicial(i))} eventHandlers={{ click: () => setDestino(i) }}>
                <Popup><strong>{i.nombre}</strong><br />{i.direccion}</Popup>
              </Marker>
            ))}
            {ubicacion && (
              <Marker position={[ubicacion.lat, ubicacion.lng]} icon={pinYo}>
                <Popup>
                  {ubicacion.fuente === 'guardada' ? 'Última ubicación guardada' : ubicacion.fuente === 'predeterminada' ? 'Centro de Santo Domingo' : 'Ubicación actual'}
                </Popup>
              </Marker>
            )}
            {ruta && <Polyline positions={ruta.puntos} pathOptions={{ color: '#548eaa', weight: 6, opacity: 0.85 }} />}
            {ruta && <Encuadre puntos={ruta.puntos} />}
          </MapContainer>
        </div>

        <aside className="tr-mapa-lado">
          {destino ? (
            <div className="surface tr-destino">
              <div className="tr-destino-cabecera">
                <h2>{destino.nombre}</h2>
                <button type="button" className="icon-button" onClick={() => setDestino(null)} aria-label="Cerrar"><X size={16} /></button>
              </div>
              <p>{destino.direccion}</p>
              {destino.horario && <p>Horario: {destino.horario}</p>}
              {destino.telefono && <p>Teléfono: {destino.telefono}</p>}
              {!destino.direccionVerificada && <span className="tr-pendiente">Dirección por confirmar</span>}
              {destino.coordenadasAproximadas && <p className="tr-texto-suave">Ubicación en el mapa aproximada</p>}
              {destino.nota && <p className="tr-texto-suave">{destino.nota}</p>}

              {!ubicacion && <p className="tr-distancia">Pulse “Mi ubicación” para trazar la ruta.</p>}
              {ruta && <p className="tr-distancia tr-con-icono"><Navigation aria-hidden="true" size={15} /> {ruta.km} km · aprox. {ruta.min} min en vehículo</p>}
              {errorRuta && ubicacion && destino.lat != null && (
                <p className="tr-texto-aviso">
                  No se pudo calcular la ruta por calles. Distancia en línea recta: {distanciaKm(ubicacion.lat, ubicacion.lng, destino.lat, destino.lng).toFixed(2)} km.
                </p>
              )}
              {destino.lat != null && (
                <a href={enlaceGoogleMaps(destino.lat, destino.lng, ubicacion)} target="_blank" rel="noreferrer" className="tr-enlace tr-con-icono">
                  Abrir en Google Maps <ExternalLink aria-hidden="true" size={13} />
                </a>
              )}
            </div>
          ) : (
            <p className="tr-recuadro">Toque una oficina del mapa o de la lista para ver cómo llegar.</p>
          )}

          {insts.cargando && <Cargando />}
          {ordenadas.map((i) => (
            <button key={i.slug} type="button" className={`surface tr-oficina ${destino?.slug === i.slug ? 'activa' : ''}`} onClick={() => setDestino(i)}>
              <strong>{i.nombre}</strong>
              {i.distanciaKm != null && <small className="tr-distancia">{i.distanciaKm.toFixed(2)} km</small>}
            </button>
          ))}
          {enLinea.map((i) => (
            <a key={i.slug} href={i.web ?? '#'} target="_blank" rel="noreferrer" className="surface tr-oficina tr-en-linea">
              <strong>{i.nombre}</strong>
              <small className="tr-texto-suave">Trámite en línea</small>
            </a>
          ))}
        </aside>
      </div>
    </>
  );
}
