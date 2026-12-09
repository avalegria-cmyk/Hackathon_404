import { CircleCheck, CircleX, Clock, Plus, RefreshCw, ShieldCheck, Trash2, TriangleAlert, WifiOff } from 'lucide-react';
import { GRAVEDADES, buscarCategoria } from './catalogo.js';
import { borrarReporte, sincronizar } from './cola.js';

const ESTADOS = {
  probable: { nombre: 'Probable', Icono: CircleCheck, clase: 'probable' },
  en_revision: { nombre: 'En revisión', Icono: Clock, clase: 'revision' },
  pendiente: { nombre: 'Pendiente de envío', Icono: WifiOff, clase: 'pendiente' },
  error: { nombre: 'No se pudo enviar', Icono: TriangleAlert, clase: 'error' },
  confirmado: { nombre: 'Confirmado', Icono: ShieldCheck, clase: 'probable' },
  descartado: { nombre: 'Descartado', Icono: CircleX, clase: 'gris' },
};

const estadoDe = ({ envio }) => {
  if (envio.revision) return ESTADOS[envio.revision];
  return envio.estado === 'enviado' ? ESTADOS[envio.validacion] ?? ESTADOS.en_revision : ESTADOS[envio.estado];
};

const fecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' });

export default function MisReportes({ reportes, alNuevo }) {
  const pendientes = reportes.filter((r) => r.envio.estado === 'pendiente').length;

  if (!reportes.length) {
    return (
      <section className="surface empty-state">
        <span className="empty-icon"><Clock size={22} aria-hidden="true" /></span>
        <h3>Todavía no has hecho reportes</h3>
        <p>Cuando reportes un evento, aquí verás si ya llegó y cómo fue validado.</p>
        <button type="button" className="button button-primary" onClick={alNuevo}><Plus size={17} aria-hidden="true" /> Hacer un reporte</button>
      </section>
    );
  }

  return (
    <section className="mis-reportes">
      {pendientes > 0 && (
        <div className="mis-reportes-aviso" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>{pendientes === 1 ? '1 reporte espera' : `${pendientes} reportes esperan`} conexión para enviarse.</span>
          <button type="button" className="button button-secondary" onClick={() => sincronizar()} disabled={!navigator.onLine}>
            <RefreshCw size={15} aria-hidden="true" /> Reintentar
          </button>
        </div>
      )}
      <ul className="mis-reportes-lista">
        {reportes.map((r) => {
          const c = buscarCategoria(r.categoria);
          const e = estadoDe(r);
          const g = GRAVEDADES.find((x) => x.id === r.gravedad);
          return (
            <li key={r.id} className="surface reporte-item">
              <span className={`categoria-icono tono-${c.tono}`}><c.Icono size={22} aria-hidden="true" /></span>
              <div className="reporte-item-texto">
                <strong>{c.nombre} · {g?.nombre}</strong>
                <small>{r.lugar?.parroquia}, {r.lugar?.canton}</small>
                <small>{fecha.format(new Date(r.creadoEn))}</small>
              </div>
              <span className={`estado-reporte estado-${e.clase}`}><e.Icono size={14} aria-hidden="true" /> {e.nombre}</span>
              {r.envio.estado !== 'enviado' && (
                <button type="button" className="icon-button" title="Quitar de este celular" aria-label="Quitar de este celular"
                  onClick={() => borrarReporte(r.id)}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
