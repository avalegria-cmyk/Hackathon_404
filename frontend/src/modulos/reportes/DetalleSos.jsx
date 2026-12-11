import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { Clock, MapPin, Navigation, Phone, Users, X } from 'lucide-react';
import { formatoKm, formatoMin, pedirRuta } from '../puntos-seguros/datos.js';
import { leerGps } from './ubicacion.js';
import { formatoDistancia, verSos } from './sos.js';

const hora = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
const titulo = (texto = '') => texto.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());

function Encuadrar({ puntos }) {
  const mapa = useMap();
  useEffect(() => {
    if (puntos.length > 1) mapa.fitBounds(puntos, { padding: [36, 36], maxZoom: 17 });
    else if (puntos.length) mapa.setView(puntos[0], 16);
  }, [mapa, puntos]);
  return null;
}

// Dónde está quien pide ayuda y cómo llegar. Se abre desde la notificación o desde la lista de SOS cercanos
export default function DetalleSos({ id, alCerrar }) {
  const [sos, setSos] = useState(null);
  const [error, setError] = useState('');
  const [yo, setYo] = useState(null);
  const [ruta, setRuta] = useState(null);

  useEffect(() => {
    let vigente = true;
    setSos(null);
    setRuta(null);
    setError('');
    verSos(id).then((s) => vigente && setSos(s)).catch((e) => vigente && setError(e.message));
    leerGps().then((p) => vigente && setYo(p)).catch(() => {});
    return () => { vigente = false; };
  }, [id]);

  useEffect(() => {
    if (!sos || !yo) return undefined;
    let vigente = true;
    pedirRuta(yo, { lat: sos.lat, lon: sos.lon }).then((r) => vigente && setRuta(r));
    return () => { vigente = false; };
  }, [sos, yo]);

  if (error) {
    return (
      <section className="surface sos-detalle" aria-live="polite">
        <div className="sos-detalle-cabecera">
          <h2>Pedido de ayuda</h2>
          <button type="button" className="icon-button" onClick={alCerrar} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <p className="sos-nota">{error}</p>
      </section>
    );
  }
  if (!sos) return <section className="surface sos-detalle"><p className="sos-nota">Cargando el pedido de ayuda…</p></section>;

  const punto = [sos.lat, sos.lon];
  const puntos = yo ? [punto, [yo.lat, yo.lon]] : [punto];
  const lugar = sos.lugar ? `${titulo(sos.lugar.parroquia)}, ${titulo(sos.lugar.canton)}` : 'Ubicación por GPS';

  return (
    <section className="surface sos-detalle" aria-labelledby="sos-detalle-titulo">
      <div className="sos-detalle-cabecera">
        <span className="sos-detalle-icono" aria-hidden="true">SOS</span>
        <div>
          <h2 id="sos-detalle-titulo">{sos.personas === 1 ? 'Una persona pide ayuda' : `${sos.personas} personas piden ayuda`}</h2>
          <p><MapPin size={13} aria-hidden="true" /> {lugar}</p>
        </div>
        <button type="button" className="icon-button" onClick={alCerrar} aria-label="Cerrar"><X size={18} /></button>
      </div>

      {sos.atendido_en && <p className="sos-atendido">Un operador ya está atendiendo este pedido.</p>}
      {sos.mensaje && <blockquote className="sos-mensaje">“{sos.mensaje}”</blockquote>}

      <ul className="sos-datos">
        <li><Clock size={14} aria-hidden="true" /> {hora.format(new Date(sos.creado_en))}</li>
        <li><Users size={14} aria-hidden="true" /> {sos.personas} {sos.personas === 1 ? 'persona' : 'personas'}</li>
        {ruta && (
          <li><Navigation size={14} aria-hidden="true" />
            {formatoKm(ruta.distancia_km)} · {formatoMin(ruta.minutos)} a pie{ruta.tipo === 'linea_recta' ? ' (línea recta)' : ''}
          </li>
        )}
        {sos.precision_m && <li>GPS con precisión de {formatoDistancia(sos.precision_m)}</li>}
      </ul>

      <MapContainer center={punto} zoom={16} className="sos-mapa" scrollWheelZoom>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        {ruta && <Polyline positions={ruta.coordenadas} pathOptions={{ color: '#d64545', weight: 5, opacity: 0.85 }} />}
        <CircleMarker center={punto} radius={11} pathOptions={{ color: '#fff', weight: 3, fillColor: '#d64545', fillOpacity: 1 }}>
          <Popup>Aquí piden ayuda</Popup>
        </CircleMarker>
        {yo && (
          <CircleMarker center={[yo.lat, yo.lon]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#294653', fillOpacity: 1 }}>
            <Popup>Estás aquí</Popup>
          </CircleMarker>
        )}
        <Encuadrar puntos={puntos} />
      </MapContainer>

      {ruta?.pasos?.length > 0 && (
        <ol className="sos-pasos">{ruta.pasos.slice(0, 6).map((p, i) => <li key={i}>{p}</li>)}</ol>
      )}
      {!yo && <p className="sos-nota">Activa tu ubicación para ver la ruta desde donde estás.</p>}

      <div className="sos-acciones">
        <a className="button button-secondary" href="tel:911"><Phone size={16} aria-hidden="true" /> Llamar al 911</a>
      </div>
      <p className="sos-nota">Ayuda solo si es seguro para ti. Si hay agua en movimiento o derrumbes, llama al 911 y espera a los rescatistas.</p>
    </section>
  );
}
