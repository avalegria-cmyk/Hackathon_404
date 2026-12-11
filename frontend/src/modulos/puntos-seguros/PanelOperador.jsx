import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../../api.js';
import { CAPAS, cercanosLocal, formatoKm } from './datos.js';
import Mapa from './Mapa.jsx';

const ESTADOS = { nueva: 'Nueva', en_camino: 'Brigada en camino', atendida: 'Atendida', descartada: 'Descartada' };

// Panel del operador: alertas SOS en el mapa para despachar la brigada, e importación de capas (solo ADMIN)
export default function PanelOperador({ puntos }) {
  const [alertas, setAlertas] = useState([]);
  const [error, setError] = useState('');
  const [elegida, setElegida] = useState(null);
  const mapa = useRef(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api('/puntos-seguros/sos');
      setAlertas(r.alertas);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    cargar();
    const cada = setInterval(cargar, 15000);
    return () => clearInterval(cada);
  }, [cargar]);

  const cambiar = async (a, estado) => {
    const nota = estado === 'en_camino' ? 'Brigada en camino' : '';
    try {
      await api(`/puntos-seguros/sos/${a.id}`, { method: 'PATCH', body: { estado, nota } });
      cargar();
    } catch (e) {
      setError(e.message);
    }
  };

  // Las alertas se dibujan como puntos en el mapa junto con los albergues
  const enMapa = useMemo(() => [
    ...alertas.filter((a) => ['nueva', 'en_camino'].includes(a.estado)).map((a) => ({
      id: a.id, tipo: 'sos', nombre: `SOS · ${a.personas} personas`, lat: a.lat, lon: a.lon, estado: a.estado === 'nueva' ? 'activo' : 'lleno', eventos: [],
    })),
    ...puntos.filter((p) => p.tipo !== 'bodega'),
  ], [alertas, puntos]);

  const activas = alertas.filter((a) => ['nueva', 'en_camino'].includes(a.estado)).length;

  return (
    <div className="ps-espacio ps-espacio-operador">
      <section className="ps-mapa-marco surface">
        <Mapa ref={mapa} puntos={enMapa} seleccionado={elegida ? { id: elegida.id } : null} alSeleccionar={(p) => setElegida(alertas.find((a) => a.id === p.id) ?? null)} />
      </section>
      <aside className="ps-panel">
        <section className="surface ps-tarjeta">
          <div className="ps-tarjeta-cabeza">
            <span className="ps-kicker">ALERTAS SOS · {activas} ACTIVAS</span>
            <button type="button" className="ps-cerrar" onClick={cargar} aria-label="Actualizar"><RefreshCw size={15} /></button>
          </div>
          {error && <p className="ps-aviso" role="alert">{error}</p>}
          {!alertas.length && !error && <p className="ps-nota">No hay alertas en las últimas 24 horas.</p>}
          <ul className="ps-sos-lista">
            {alertas.map((a) => {
              const cerca = cercanosLocal(puntos, { lat: a.lat, lon: a.lon }).recomendado;
              return (
                <li key={a.id} className={`ps-alerta ps-alerta-op-${a.estado} ${elegida?.id === a.id ? 'elegida' : ''}`}>
                  <button type="button" className="ps-alerta-ver" onClick={() => { setElegida(a); mapa.current?.centrar(a.lat, a.lon, 15); }}>
                    <strong>{a.personas} {a.personas === 1 ? 'persona' : 'personas'}{a.mensaje ? ` · ${a.mensaje}` : ''}</strong>
                    <small>
                      {new Date(`${a.recibido.replace(' ', 'T')}Z`).toLocaleTimeString('es-EC', { timeStyle: 'short' })}
                      {' · '}{a.via === 'mesh' ? `por red mesh (${a.saltos} ${a.saltos === 1 ? 'salto' : 'saltos'})` : 'directa'}
                      {a.precision_m ? ` · ±${a.precision_m} m` : ''}
                    </small>
                    {cerca && <small>Punto seguro: {cerca.nombre} ({CAPAS[cerca.tipo].corto}, {formatoKm(cerca.distancia.km)})</small>}
                  </button>
                  <div className="ps-operador-fila">
                    <span className={`ps-estado ps-sos-${a.estado}`}>{ESTADOS[a.estado]}</span>
                    {a.estado === 'nueva' && <button type="button" className="button button-primary ps-boton-chico" onClick={() => cambiar(a, 'en_camino')}>Enviar brigada</button>}
                    {['nueva', 'en_camino'].includes(a.estado) && <button type="button" className="button button-secondary ps-boton-chico" onClick={() => cambiar(a, 'atendida')}>Atendida</button>}
                    {a.estado === 'nueva' && <button type="button" className="enlace" onClick={() => cambiar(a, 'descartada')}>Descartar</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </aside>
    </div>
  );
}
