import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CapaTeselas } from './capaTeselas.js';
import { calificacionDe } from './datos.js';

// Íconos de cada capa como SVG en texto (Leaflet los pone dentro de un divIcon, sin imágenes externas)
const SVG = {
  albergue: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  comite_comunitario: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3.5 20c.6-3.6 3-5.5 5.5-5.5s4.9 1.9 5.5 5.5"/><path d="M15 14.7c2.6-.4 4.8 1.2 5.5 4.8"/>',
  punto_encuentro: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  zona_alta: '<path d="m3 20 6.5-11 4 6 2.5-4 5 9z"/><path d="m8 11.5 1.5 1.5 1.5-2"/>',
  bodega: '<path d="M3 9 12 4l9 5v11H3z"/><path d="M7 20v-7h10v7"/><path d="M7 16h10"/>',
  voluntario: '<circle cx="12" cy="5" r="2.5"/><path d="M8 22l1.5-8H8l1-5h6l1 5h-1.5L16 22"/><path d="M10.5 14h3"/>',
  sos: '<path d="M12 8v5"/><path d="M12 16.5h.01"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
};
const icono = (tipo, lado = 17) => `<svg viewBox="0 0 24 24" width="${lado}" height="${lado}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[tipo] ?? SVG.albergue}</svg>`;

const ECUADOR = L.latLngBounds([-5.1, -81.2], [1.6, -75.1]);
const ZOOM_SIN_GRUPOS = 11;
const MILLA_GRUPO = 84; // tamaño en píxeles de cada celda de agrupación

// Varios albergues de una misma parroquia comparten el punto aproximado: se abren en espiral para poder tocarlos
const separarRepetidos = (puntos, mapa, zoom) => {
  const porCoordenada = new Map();
  for (const p of puntos) {
    const clave = `${p.lat},${p.lon}`;
    if (!porCoordenada.has(clave)) porCoordenada.set(clave, []);
    porCoordenada.get(clave).push(p);
  }
  const salida = [];
  for (const grupo of porCoordenada.values()) {
    if (grupo.length === 1) { salida.push({ p: grupo[0], latlng: L.latLng(grupo[0].lat, grupo[0].lon) }); continue; }
    const centro = mapa.project([grupo[0].lat, grupo[0].lon], zoom);
    grupo.forEach((p, i) => {
      const angulo = i * 2.399963; // ángulo áureo
      const radio = 16 + 9 * Math.sqrt(i);
      salida.push({ p, latlng: mapa.unproject(centro.add([Math.cos(angulo) * radio, Math.sin(angulo) * radio]), zoom), apilado: true });
    });
  }
  return salida;
};

const Mapa = forwardRef(function Mapa({ puntos, ubicacion, seleccionado, ruta, alSeleccionar, alClicMapa, modoMover }, ref) {
  const contenedor = useRef(null);
  const mapa = useRef(null);
  const capaPuntos = useRef(null);
  const capaRuta = useRef(null);
  const capaYo = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { alSeleccionar, alClicMapa };

  useImperativeHandle(ref, () => ({
    centrar: (lat, lon, zoom = 15) => mapa.current?.flyTo([lat, lon], zoom, { duration: 0.8 }),
    verEcuador: () => mapa.current?.fitBounds(ECUADOR),
    ajustar: (coords) => coords?.length && mapa.current?.fitBounds(L.latLngBounds(coords), { padding: [50, 50], maxZoom: 16 }),
    limites: () => mapa.current?.getBounds(),
    zoom: () => mapa.current?.getZoom(),
  }));

  useEffect(() => {
    const m = L.map(contenedor.current, { zoomControl: false, minZoom: 5, maxZoom: 18, attributionControl: true, worldCopyJump: false });
    m.fitBounds(ECUADOR);
    new CapaTeselas({ maxZoom: 18, attribution: '© colaboradores de <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap</a> · Albergues: SNGR' }).addTo(m);
    L.control.zoom({ position: 'topleft', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(m);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(m);
    capaPuntos.current = L.layerGroup().addTo(m);
    capaRuta.current = L.layerGroup().addTo(m);
    capaYo.current = L.layerGroup().addTo(m);
    m.on('click', (e) => callbacks.current.alClicMapa?.(e.latlng));
    mapa.current = m;
    // El contenedor puede cambiar de tamaño (menú, celular girado)
    const observar = new ResizeObserver(() => m.invalidateSize());
    observar.observe(contenedor.current);
    return () => { observar.disconnect(); m.remove(); mapa.current = null; };
  }, []);

  // Dibuja los puntos: agrupados con un contador si el mapa está lejos, uno por uno si está cerca
  useEffect(() => {
    const m = mapa.current;
    if (!m) return undefined;
    const dibujar = () => {
      const capa = capaPuntos.current;
      capa.clearLayers();
      const zoom = m.getZoom();
      const vista = m.getBounds().pad(0.3);
      const enVista = puntos.filter((p) => vista.contains([p.lat, p.lon]));
      // Las alertas SOS nunca se agrupan: el operador tiene que verlas siempre
      const alertas = enVista.filter((p) => p.tipo === 'sos');
      const visibles = enVista.filter((p) => p.tipo !== 'sos');

      if (zoom < ZOOM_SIN_GRUPOS) {
        const celdas = new Map();
        for (const p of visibles) {
          const px = m.project([p.lat, p.lon], zoom);
          const clave = `${Math.floor(px.x / MILLA_GRUPO)}:${Math.floor(px.y / MILLA_GRUPO)}`;
          if (!celdas.has(clave)) celdas.set(clave, []);
          celdas.get(clave).push(p);
        }
        for (const grupo of celdas.values()) {
          if (grupo.length === 1 && zoom >= 9) {
            agregarMarcador(capa, grupo[0], L.latLng(grupo[0].lat, grupo[0].lon));
            continue;
          }
          const lat = grupo.reduce((s, p) => s + p.lat, 0) / grupo.length;
          const lon = grupo.reduce((s, p) => s + p.lon, 0) / grupo.length;
          const tipos = new Set(grupo.map((p) => p.tipo));
          const clase = tipos.size === 1 ? `ps-grupo-${[...tipos][0]}` : 'ps-grupo-mixto';
          const html = tipos.size === 1 && !tipos.has('albergue')
            ? `<div class="ps-grupo-cuerpo">${icono([...tipos][0], 13)}<span>${grupo.length}</span></div>`
            : `<div class="ps-grupo-cuerpo"><i></i><span>${grupo.length}</span></div>`;
          const marca = L.marker([lat, lon], {
            icon: L.divIcon({ className: `ps-grupo ${clase}`, html, iconSize: [0, 0], iconAnchor: [0, 0] }),
            keyboard: true, title: `${grupo.length} puntos: acercar`,
          });
          marca.on('click', () => m.flyToBounds(L.latLngBounds(grupo.map((p) => [p.lat, p.lon])), { padding: [60, 60], maxZoom: Math.max(zoom + 2, ZOOM_SIN_GRUPOS) }));
          capa.addLayer(marca);
        }
      } else {
        for (const { p, latlng, apilado } of separarRepetidos(visibles, m, zoom)) agregarMarcador(capa, p, latlng, apilado);
      }
      for (const a of alertas) agregarMarcador(capa, a, L.latLng(a.lat, a.lon));
    };
    const agregarMarcador = (capa, p, latlng, apilado = false) => {
      const clases = ['ps-marcador', `ps-tipo-${p.tipo}`, p.tipo === 'albergue' ? `ps-cal-${calificacionDe(p)}` : '', p.estado !== 'activo' ? `ps-estado-${p.estado}` : '',
        seleccionado?.id === p.id ? 'ps-elegido' : '', apilado ? 'ps-apilado' : ''].filter(Boolean).join(' ');
      const marca = L.marker(latlng, {
        icon: L.divIcon({ className: clases, html: `${icono(p.tipo)}${p.tipo === 'albergue' ? '<b></b>' : ''}`, iconSize: [34, 34], iconAnchor: [17, 17] }),
        title: p.nombre, keyboard: true, riseOnHover: true, zIndexOffset: seleccionado?.id === p.id ? 1000 : 0,
      });
      marca.on('click', (e) => { L.DomEvent.stopPropagation(e); callbacks.current.alSeleccionar?.(p); });
      capa.addLayer(marca);
    };
    dibujar();
    m.on('zoomend moveend', dibujar);
    return () => m.off('zoomend moveend', dibujar);
  }, [puntos, seleccionado]);

  // Ubicación de la persona
  useEffect(() => {
    const capa = capaYo.current;
    if (!capa) return;
    capa.clearLayers();
    if (!ubicacion) return;
    if (ubicacion.precision && ubicacion.precision < 3000) {
      capa.addLayer(L.circle([ubicacion.lat, ubicacion.lon], { radius: ubicacion.precision, className: 'ps-precision', interactive: false }));
    }
    capa.addLayer(L.marker([ubicacion.lat, ubicacion.lon], {
      icon: L.divIcon({ className: 'ps-yo', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
      title: 'Tu ubicación', zIndexOffset: 2000, keyboard: false,
    }));
  }, [ubicacion]);

  // Ruta al punto seguro: línea continua si es por calles, punteada si es línea recta (sin conexión)
  useEffect(() => {
    const capa = capaRuta.current;
    if (!capa) return;
    capa.clearLayers();
    if (!ruta?.coordenadas?.length) return;
    const recta = ruta.tipo === 'linea_recta';
    capa.addLayer(L.polyline(ruta.coordenadas, { className: 'ps-ruta-borde', interactive: false }));
    capa.addLayer(L.polyline(ruta.coordenadas, { className: recta ? 'ps-ruta ps-ruta-recta' : 'ps-ruta', interactive: false }));
  }, [ruta]);

  return <div ref={contenedor} className={`ps-mapa ${modoMover ? 'ps-mapa-mover' : ''}`} role="application" aria-label="Mapa de puntos seguros" />;
});

export default Mapa;
