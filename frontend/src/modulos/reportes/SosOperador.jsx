import { useCallback, useEffect, useState } from 'react';
import { BellRing, CircleCheck, MapPin, Radio, RadioTower, Users } from 'lucide-react';
import DetalleSos from './DetalleSos.jsx';
import { atenderSos, sosDelPanel } from './sos.js';

const REFRESCAR_MS = 20_000;
const hora = new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short' });
const titulo = (texto = '') => texto.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());

// Pedidos de ayuda (SOS) de las últimas 48 h para el operador: primero los que nadie ha atendido
export default function SosOperador() {
  const [lista, setLista] = useState([]);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(null);
  const [atendiendo, setAtendiendo] = useState('');

  const cargar = useCallback(async () => {
    try {
      setLista((await sosDelPanel()).sos);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    cargar();
    const intervalo = setInterval(cargar, REFRESCAR_MS);
    return () => clearInterval(intervalo);
  }, [cargar]);

  const atender = async (id) => {
    setAtendiendo(id);
    try {
      await atenderSos(id);
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setAtendiendo('');
    }
  };

  const activos = lista.filter((s) => !s.atendido_en);
  if (!lista.length && !error) return null;

  return (
    <section className="sos-operador" aria-labelledby="sos-operador-titulo">
      <h2 id="sos-operador-titulo" className={activos.length ? 'hay' : ''}>
        <BellRing size={17} aria-hidden="true" /> Pedidos de ayuda (SOS) · {activos.length ? `${activos.length} sin atender` : 'todos atendidos'}
      </h2>
      {error && <p className="sos-nota" role="alert">{error}</p>}
      {abierto && <DetalleSos id={abierto} alCerrar={() => setAbierto(null)} />}
      <ul>
        {lista.map((s) => (
          <li key={s.id} className={`surface sos-operador-item ${s.atendido_en ? 'atendido' : ''}`}>
            <span className="sos-detalle-icono" aria-hidden="true">SOS</span>
            <div>
              <strong><Users size={13} aria-hidden="true" /> {s.personas} {s.personas === 1 ? 'persona' : 'personas'}
                {s.usuario_nombre ? ` · ${s.usuario_nombre}` : ' · sin cuenta'}</strong>
              <small><MapPin size={12} aria-hidden="true" /> {s.lugar ? `${titulo(s.lugar.parroquia)}, ${titulo(s.lugar.canton)}` : `${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}`}
                {' · '}{hora.format(new Date(s.creado_en))}</small>
              <small>
                {s.canal === 'mesh' && <><Radio size={12} aria-hidden="true" /> Llegó por la red mesh ({s.saltos} saltos) · </>}
                {s.canal === 'nodo' && <><RadioTower size={12} aria-hidden="true" /> Botón de la estación comunitaria · </>}
                Avisados cerca: {s.avisados}{s.atendido_en ? ` · Atendido ${hora.format(new Date(s.atendido_en))}` : ''}
              </small>
              {s.mensaje && <em>“{s.mensaje}”</em>}
            </div>
            <div className="sos-operador-acciones">
              <button type="button" className="button button-secondary" onClick={() => setAbierto(s.id)}>Ver en el mapa</button>
              {!s.atendido_en && (
                <button type="button" className="button button-primary" onClick={() => atender(s.id)} disabled={atendiendo === s.id}>
                  <CircleCheck size={15} aria-hidden="true" /> {atendiendo === s.id ? 'Guardando…' : 'Marcar atendido'}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
