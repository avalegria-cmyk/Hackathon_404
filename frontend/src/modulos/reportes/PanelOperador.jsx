import { useCallback, useEffect, useState } from 'react';
import { CircleCheck, CircleX, MapPin, RefreshCw, TriangleAlert, Users } from 'lucide-react';
import { api } from '../../api.js';
import { AFECTACIONES, GRAVEDADES, buscarCategoria } from './catalogo.js';
import SosOperador from './SosOperador.jsx';

const FILTROS = [
  { id: 'en_revision', nombre: 'En revisión' },
  { id: 'probable', nombre: 'Probables' },
  { id: 'todos', nombre: 'Todos' },
];

const LOCALIDAD = {
  confirmada: { texto: 'GPS coincide con la parroquia', clase: 'estado-probable' },
  no_coincide: { texto: 'GPS lejos de la parroquia', clase: 'estado-error' },
  sin_gps: { texto: 'Sin GPS, parroquia elegida a mano', clase: 'estado-pendiente' },
};

const fecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
const titulo = (texto = '') => texto.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());

// Pestaña solo para OPERADOR o ADMIN: confirma o descarta los reportes que llegan
export default function PanelOperador() {
  const [vista, setVista] = useState('pendientes');
  const [filtro, setFiltro] = useState('en_revision');
  const [reportes, setReportes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const consulta = vista === 'revisados' ? '?revisados=true' : `?estado=${filtro}`;
      const { reportes: lista } = await api(`/reportes/revision${consulta}`);
      setReportes(lista);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [vista, filtro]);

  useEffect(() => { cargar(); }, [cargar]);

  const decidir = async (id, decision, nota) => {
    await api(`/reportes/${encodeURIComponent(id)}/revision`, { method: 'PATCH', body: { decision, nota } });
    setReportes((lista) => lista.filter((r) => r.id !== id));
  };

  const urgentes = reportes.filter((r) => r.personas_en_peligro).length;

  return (
    <section className="panel-operador">
      <SosOperador />
      <div className="panel-barra">
        <div className="opciones-chips" role="group" aria-label="Qué reportes ver">
          <button type="button" className={`chip ${vista === 'pendientes' ? 'activa' : ''}`} aria-pressed={vista === 'pendientes'} onClick={() => setVista('pendientes')}>Por revisar</button>
          <button type="button" className={`chip ${vista === 'revisados' ? 'activa' : ''}`} aria-pressed={vista === 'revisados'} onClick={() => setVista('revisados')}>Revisados</button>
        </div>
        {vista === 'pendientes' && (
          <label className="field panel-filtro">
            <span className="oculto">Filtrar por resultado del modelo</span>
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              {FILTROS.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="button button-secondary" onClick={cargar} disabled={cargando}>
          <RefreshCw size={15} aria-hidden="true" /> Actualizar
        </button>
      </div>

      {vista === 'pendientes' && urgentes > 0 && (
        <p className="panel-urgente" role="status"><Users size={17} aria-hidden="true" /> {urgentes === 1 ? '1 reporte con' : `${urgentes} reportes con`} personas en peligro. Están primero.</p>
      )}
      {error && <p className="login-error" role="alert"><TriangleAlert size={15} aria-hidden="true" /> {error}</p>}
      {!cargando && !error && !reportes.length && (
        <div className="surface empty-state">
          <span className="empty-icon"><CircleCheck size={22} aria-hidden="true" /></span>
          <h3>{vista === 'pendientes' ? 'No hay reportes por revisar' : 'Todavía no se ha revisado ningún reporte'}</h3>
        </div>
      )}
      <ul className="panel-lista">
        {reportes.map((r) => <TarjetaRevision key={r.id} reporte={r} revisado={vista === 'revisados'} alDecidir={decidir} />)}
      </ul>
    </section>
  );
}

function TarjetaRevision({ reporte: r, revisado, alDecidir }) {
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState('');
  const [error, setError] = useState('');
  const c = buscarCategoria(r.categoria);
  const g = GRAVEDADES.find((x) => x.id === r.gravedad);
  const loc = LOCALIDAD[r.localidad] ?? LOCALIDAD.sin_gps;
  const afecta = AFECTACIONES.filter((a) => r.afectaciones.includes(a.id)).map((a) => a.nombre);

  const decidir = async (decision) => {
    setEnviando(decision);
    setError('');
    try {
      await alDecidir(r.id, decision, nota);
    } catch (e) {
      setError(e.message);
      setEnviando('');
    }
  };

  return (
    <li className={`surface panel-tarjeta ${r.personas_en_peligro ? 'urgente' : ''}`}>
      <header className="panel-tarjeta-cabecera">
        <span className={`categoria-icono tono-${c.tono}`}><c.Icono size={22} aria-hidden="true" /></span>
        <div className="reporte-item-texto">
          <strong>{c.nombre} · <span className={`texto-gravedad gravedad-${r.gravedad}`}>{g?.nombre}</span></strong>
          <small><MapPin size={12} aria-hidden="true" /> {titulo(r.lugar.parroquia)}, {titulo(r.lugar.canton)}, {titulo(r.lugar.provincia)}</small>
          <small>{fecha.format(new Date(r.recibido_en))}{r.usuario_nombre ? ` · ${r.usuario_nombre}` : ''}</small>
        </div>
        {r.personas_en_peligro && <span className="estado-reporte estado-error"><Users size={13} aria-hidden="true" /> Personas en peligro</span>}
      </header>

      <div className="panel-datos">
        <span className={`estado-reporte ${r.estado === 'probable' ? 'estado-probable' : 'estado-revision'}`}>
          Modelo: {r.estado === 'probable' ? 'Probable' : 'En revisión'}{r.probabilidad != null ? ` (${Math.round(r.probabilidad * 100)} %)` : ''}
        </span>
        <span className={`estado-reporte ${loc.clase}`}>{loc.texto}</span>
        {afecta.length > 0 && <span className="estado-reporte estado-gris">Afectó: {afecta.join(', ')}</span>}
      </div>

      {(r.descripcion || r.foto) && (
        <div className="panel-detalle">
          {r.foto && <a href={r.foto} target="_blank" rel="noreferrer"><img src={r.foto} alt={`Foto del reporte de ${c.nombre.toLowerCase()}`} /></a>}
          {r.descripcion && <p>“{r.descripcion}”</p>}
        </div>
      )}

      {revisado ? (
        <p className={`panel-decision ${r.revision}`}>
          {r.revision === 'confirmado' ? <CircleCheck size={16} aria-hidden="true" /> : <CircleX size={16} aria-hidden="true" />}
          {r.revision === 'confirmado' ? 'Confirmado' : 'Descartado'} el {fecha.format(new Date(r.revisado_en))}
          {r.nota_revision ? ` · ${r.nota_revision}` : ''}
        </p>
      ) : (
        <div className="panel-acciones">
          <label className="field">
            <span className="oculto">Nota del operador</span>
            <input value={nota} maxLength={200} onChange={(e) => setNota(e.target.value)} placeholder="Nota (opcional): cómo se verificó" />
          </label>
          <button type="button" className="button panel-confirmar" disabled={Boolean(enviando)} onClick={() => decidir('confirmado')}>
            <CircleCheck size={16} aria-hidden="true" /> {enviando === 'confirmado' ? 'Guardando…' : 'Confirmar'}
          </button>
          <button type="button" className="button button-secondary" disabled={Boolean(enviando)} onClick={() => decidir('descartado')}>
            <CircleX size={16} aria-hidden="true" /> {enviando === 'descartado' ? 'Guardando…' : 'Descartar'}
          </button>
        </div>
      )}
      {error && <p className="reporte-aviso" role="alert">{error}</p>}
    </li>
  );
}
