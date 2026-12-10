import { useState } from 'react';
import { BookOpenCheck, Files, ListChecks, MapPinned, Phone, Settings } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './tramites.css';
import Encabezado from '../../components/Encabezado.jsx';
import { leerSesion } from '../../api.js';
import AvisoAlerta from './AvisoAlerta.jsx';
import Capacitacion from './Capacitacion.jsx';
import Asistente from './Asistente.jsx';
import Mapa from './Mapa.jsx';
import Catalogo from './Catalogo.jsx';
import DetalleTramite from './DetalleTramite.jsx';
import Admin from './Admin.jsx';

const VISTAS = [
  { id: 'capacitacion', nombre: 'Capacitación', icono: BookOpenCheck },
  { id: 'asistente', nombre: '¿Qué perdí?', icono: ListChecks },
  { id: 'mapa', nombre: 'Mapa de oficinas', icono: MapPinned },
  { id: 'tramites', nombre: 'Todos los trámites', icono: Files },
];

// Pantalla del Módulo 2: capacitación, asistente, mapa y catálogo de trámites post-desastre
export default function TramitesModulo({ modulo }) {
  const [vista, setVista] = useState({ id: 'capacitacion' });
  const ir = (id, datos = {}) => setVista({ id, ...datos });

  const esAdmin = String(leerSesion()?.usuario?.rol ?? '').toUpperCase() === 'ADMIN';
  const pestanas = esAdmin ? [...VISTAS, { id: 'admin', nombre: 'Administración', icono: Settings }] : VISTAS;
  const activa = vista.id === 'tramite' ? 'tramites' : vista.id;

  return (
    <div className="tr-modulo">
      <Encabezado
        icono={modulo.icono}
        kicker={`MÓDULO ${modulo.numero}`}
        titulo={modulo.nombre}
        descripcion="Si perdió su casa, sus documentos o sus cultivos en Santo Domingo de los Tsáchilas: qué trámite hacer, dónde, qué le piden y cómo llegar."
        metrica="Emergencias: 911"
      />

      <AvisoAlerta alVerQueHacer={() => ir('capacitacion', { fase: 'DURANTE' })} />

      <nav className="tr-pestanas tr-no-imprimir" aria-label="Secciones del módulo">
        {pestanas.map(({ id, nombre, icono: Icono }) => (
          <button key={id} type="button" className={`tr-pestana ${activa === id ? 'activa' : ''}`} aria-current={activa === id ? 'page' : undefined} onClick={() => ir(id)}>
            <Icono aria-hidden="true" size={17} /> {nombre}
          </button>
        ))}
        <a className="tr-pestana tr-emergencia" href="tel:911"><Phone aria-hidden="true" size={17} /> 911</a>
      </nav>

      <div className="tr-vista">
        {vista.id === 'capacitacion' && <Capacitacion faseInicial={vista.fase} />}
        {vista.id === 'asistente' && <Asistente ir={ir} />}
        {vista.id === 'mapa' && <Mapa institucion={vista.institucion} origen={vista.origen} />}
        {vista.id === 'tramites' && <Catalogo ir={ir} />}
        {vista.id === 'tramite' && <DetalleTramite slug={vista.slug} ir={ir} />}
        {vista.id === 'admin' && <Admin />}
      </div>

      <p className="tr-aviso-legal">
        Información referencial: confirme requisitos y costos en las fuentes oficiales. Los registros y bonos del Estado son gratuitos; no pague a intermediarios.
      </p>
    </div>
  );
}
