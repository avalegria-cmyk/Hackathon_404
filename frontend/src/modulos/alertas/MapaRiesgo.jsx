import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { CircleMarker, GeoJSON, MapContainer, Pane, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { buscarCategoria } from '../reportes/catalogo.js';
import { NIVEL, nombreZona } from './zonas.js';

const ECUADOR = [-1.6, -78.4];
const COLOR_REPORTE = { inundacion: '#2f7fb0', deslizamiento: '#8a6236', lluvia_fuerte: '#4f6fa8' };

const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Mueve el mapa a la ubicación o a la cuenca elegida
function Enfocar({ enfocar }) {
  const mapa = useMap();
  useEffect(() => {
    if (!enfocar) return;
    if (enfocar.feature) mapa.flyToBounds(L.geoJSON(enfocar.feature).getBounds(), { padding: [30, 30], maxZoom: 10 });
    else mapa.flyTo([enfocar.lat, enfocar.lon], enfocar.zoom);
  }, [enfocar, mapa]);
  return null;
}

// Leaflet no se entera si cambia el tamaño de su caja (celular girado, menú que se abre): se le avisa
function AjustarTamano() {
  const mapa = useMap();
  useEffect(() => {
    const observador = new ResizeObserver(() => mapa.invalidateSize());
    observador.observe(mapa.getContainer());
    return () => observador.disconnect();
  }, [mapa]);
  return null;
}

export default function MapaRiesgo({ capas, riesgo, ubicacion, enfocar, nodo }) {
  const cuencas = riesgo?.cuencas;

  // Leaflet no repinta un GeoJSON si cambian sus datos: la key cambia con cada cálculo
  const clave = riesgo?.calculado ?? 'cargando';

  const estiloCuenca = useMemo(() => (f) => {
    const c = cuencas?.[String(f.properties.id)];
    const nivel = c?.nivel ?? 'bajo';
    return {
      color: nivel === 'bajo' ? '#9fbfcf' : NIVEL[nivel].color,
      weight: nivel === 'bajo' ? 0.6 : 1.4,
      fillColor: NIVEL[nivel].color,
      fillOpacity: nivel === 'alto' ? 0.38 : nivel === 'medio' ? 0.26 : 0.04,
    };
  }, [cuencas]);

  const alCrearCuenca = (f, capa) => {
    const c = cuencas?.[String(f.properties.id)];
    if (!c) return;
    const motivos = c.motivos.length ? `<ul>${c.motivos.map((m) => `<li>${escapar(m)}</li>`).join('')}</ul>` : '<p>Sin señales de crecida.</p>';
    capa.bindPopup(`<strong>${escapar(nombreZona(c.parroquias, c.centro))}</strong><p class="popup-nivel" style="color:${NIVEL[c.nivel].color}">${NIVEL[c.nivel].nombre}</p>${motivos}`);
  };

  const estiloRio = (f) => ({ color: '#2a7fc0', weight: Math.max(0.6, (f.properties.orden - 3) * 0.7), opacity: 0.75 });

  return (
    <MapContainer center={ECUADOR} zoom={7} minZoom={6} maxZoom={15} className="mapa-riesgo" scrollWheelZoom>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      {capas && <GeoJSON key={clave} data={capas.cuencas} style={estiloCuenca} onEachFeature={alCrearCuenca} />}
      {capas && (
        <Pane name="rios" style={{ zIndex: 410, pointerEvents: 'none' }}>
          <GeoJSON data={capas.rios} style={estiloRio} interactive={false} />
        </Pane>
      )}
      <Pane name="puntos" style={{ zIndex: 620 }}>
        {riesgo?.reportes.map((r) => {
          const cat = buscarCategoria(r.categoria);
          return (
            <CircleMarker key={r.id} center={[r.lat, r.lon]} radius={7}
              pathOptions={{ color: '#fff', weight: 2, fillColor: COLOR_REPORTE[r.categoria] ?? '#5f7380', fillOpacity: 1 }}>
              <Popup>
                <strong>{cat?.nombre ?? r.categoria}</strong> · {r.gravedad}
                <br />{r.lugar.parroquia}, {r.lugar.canton}
                <br />{r.revision === 'confirmado' ? 'Confirmado por un operador' : r.estado === 'probable' ? 'Probable' : 'En revisión'}
                {r.personas_en_peligro && <><br /><b>Personas en peligro</b></>}
                <br /><small>{new Date(r.recibido_en).toLocaleString('es-EC')}{r.ubicacion_aproximada ? ' · ubicación aproximada' : ''}</small>
              </Popup>
            </CircleMarker>
          );
        })}
                {nodo && (
          <CircleMarker center={[nodo.lat, nodo.lon]} radius={11}
            pathOptions={{ color: '#fff', weight: 3, fillColor: NIVEL[nodo.nivel].color, fillOpacity: 1 }}>
            <Popup>
              <strong>Estación comunitaria (ESP32)</strong>
              <br />{NIVEL[nodo.nivel].nombre} · terreno inclinado {Math.round(nodo.inclinacion)}°
              {nodo.motivos.map((m) => <span key={m}><br />{m}</span>)}
              <br /><small>{new Date(nodo.hora).toLocaleTimeString('es-EC')}{nodo.modo === 'demo' ? ' · ubicación fija' : ''}</small>
            </Popup>
          </CircleMarker>
        )}
        
        {ubicacion && (
          <CircleMarker center={[ubicacion.lat, ubicacion.lon]} radius={9}
            pathOptions={{ color: '#fff', weight: 3, fillColor: '#294653', fillOpacity: 1 }}>
            <Popup>Estás aquí</Popup>
          </CircleMarker>
        )}
      </Pane>
      <Enfocar enfocar={enfocar} />
      <AjustarTamano />
    </MapContainer>
  );
}
