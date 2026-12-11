import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock3, Minus, Plus, Radio, Siren, Trash2, X } from 'lucide-react';
import { CAPAS, formatoKm } from './datos.js';
import { borrarAlerta, crearAlerta, sincronizarSos } from './sos.js';

const MENSAJES = ['El agua está subiendo', 'Estamos atrapados', 'Hay heridos', 'Hay niños o adultos mayores'];
const SEGUIMIENTO = { nueva: 'Recibida por el centro de operaciones', en_camino: 'Brigada en camino', atendida: 'Atendida', descartada: 'Cerrada por el operador' };
const ENVIO = {
  pendiente: 'Guardada en el celular. Se enviará apenas haya señal o por otro celular cercano (red mesh).',
  enviada: 'Enviada',
  entregada: 'Entregada por otro celular',
  rechazada: 'No se pudo enviar',
};

// Botón de pánico flotante sobre el mapa
export default function BotonSos({ ubicacion, alUbicar, leerGps }) {
  const [abierto, setAbierto] = useState(false);
  const [personas, setPersonas] = useState(1);
  const [mensaje, setMensaje] = useState('');
  const [estado, setEstado] = useState(null); // { fase: 'enviando' | 'listo' | 'error', alerta, texto }
  const dialogo = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    dialogo.current?.focus();
    const cerrar = (e) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('keydown', cerrar);
    return () => window.removeEventListener('keydown', cerrar);
  }, [abierto]);

  const enviar = async () => {
    setEstado({ fase: 'enviando', texto: 'Leyendo tu ubicación…' });
    let pos = ubicacion;
    try {
      pos = await leerGps();
      alUbicar(pos);
    } catch (e) {
      if (!pos) {
        setEstado({ fase: 'error', texto: `${e.message.replace('Toca el mapa donde estás.', '')} Usa "¿Qué hay cerca de mí?" y toca el mapa donde estás; luego vuelve a enviar la alerta.` });
        return;
      }
    }
    setEstado({ fase: 'enviando', texto: 'Enviando alerta…' });
    const alerta = await crearAlerta({ lat: pos.lat, lon: pos.lon, precision: pos.precision, personas, mensaje });
    setEstado({ fase: 'listo', alerta });
  };

  const cerrar = () => { setAbierto(false); setEstado(null); setMensaje(''); setPersonas(1); };
  const recomendado = estado?.alerta?.respuesta?.recomendado;

  return (
    <>
      <button type="button" className="ps-sos" onClick={() => setAbierto(true)} aria-haspopup="dialog">
        <Siren size={20} aria-hidden="true" /><span>SOS</span>
      </button>

      {abierto && (
        <div className="ps-sos-fondo" role="presentation" onClick={(e) => e.target === e.currentTarget && cerrar()}>
          <div className="ps-sos-hoja surface" role="dialog" aria-modal="true" aria-labelledby="ps-sos-titulo" tabIndex={-1} ref={dialogo}>
            <div className="ps-tarjeta-cabeza">
              <h2 id="ps-sos-titulo"><Siren size={20} aria-hidden="true" /> Pedir ayuda</h2>
              <button type="button" className="ps-cerrar" onClick={cerrar} aria-label="Cerrar"><X size={16} /></button>
            </div>

            {!estado || estado.fase === 'error' ? (
              <>
                <p className="ps-sos-texto">Envía tu ubicación al centro de operaciones. Úsalo solo en una emergencia real. Si puedes, llama también al <a href="tel:911">911</a>.</p>
                <div className="ps-sos-personas">
                  <span>¿Cuántas personas están contigo?</span>
                  <div>
                    <button type="button" onClick={() => setPersonas((n) => Math.max(1, n - 1))} aria-label="Menos personas"><Minus size={16} /></button>
                    <strong aria-live="polite">{personas}</strong>
                    <button type="button" onClick={() => setPersonas((n) => Math.min(500, n + 1))} aria-label="Más personas"><Plus size={16} /></button>
                  </div>
                </div>
                <div className="ps-sos-chips" role="group" aria-label="Mensaje rápido">
                  {MENSAJES.map((m) => (
                    <button key={m} type="button" className={mensaje === m ? 'activo' : ''} aria-pressed={mensaje === m} onClick={() => setMensaje(mensaje === m ? '' : m)}>{m}</button>
                  ))}
                </div>
                {estado?.fase === 'error' && <p className="ps-aviso" role="alert">{estado.texto}</p>}
                <button type="button" className="ps-sos-enviar" onClick={enviar}><Siren size={20} aria-hidden="true" /> Enviar alerta SOS</button>
              </>
            ) : estado.fase === 'enviando' ? (
              <p className="ps-sos-texto" role="status"><span className="carga-giro" aria-hidden="true" /> {estado.texto}</p>
            ) : (
              <div className="ps-sos-listo" role="status">
                {estado.alerta.estado === 'enviada' ? (
                  <p className="ps-sos-ok"><CheckCircle2 size={20} aria-hidden="true" /> Alerta recibida por el centro de operaciones.</p>
                ) : estado.alerta.estado === 'rechazada' ? (
                  <p className="ps-aviso">{estado.alerta.error}. Llama al 911.</p>
                ) : (
                  <p className="ps-sos-pendiente"><Radio size={20} aria-hidden="true" /> {ENVIO.pendiente}</p>
                )}
                {recomendado && (
                  <p className="ps-sos-texto">Si puedes moverte sin riesgo, ve a <strong>{recomendado.nombre}</strong> ({CAPAS[recomendado.tipo]?.corto}, {formatoKm(recomendado.distancia.km)} al {recomendado.distancia.hacia}).</p>
                )}
                <div className="ps-acciones">
                  <a className="button button-primary ps-boton" href="tel:911">Llamar al 911</a>
                  <button type="button" className="button button-secondary ps-boton" onClick={cerrar}>Cerrar</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// Historial de alertas de este celular y su seguimiento
export function MisAlertas({ alertas }) {
  if (!alertas.length) {
    return (
      <section className="surface ps-tarjeta ps-vacio">
        <Siren size={28} aria-hidden="true" />
        <strong>No has enviado alertas</strong>
        <p>Si estás en peligro, toca el botón rojo SOS del mapa. La alerta se guarda en tu celular y sale apenas haya señal o pase por otro celular cercano.</p>
      </section>
    );
  }
  return (
    <section className="ps-lista-alertas">
      <div className="ps-operador-fila">
        <button type="button" className="button button-secondary ps-boton" onClick={sincronizarSos}>Actualizar estado</button>
      </div>
      {alertas.map((a) => (
        <article key={a.id} className={`surface ps-alerta ps-alerta-${a.estado}`}>
          <div className="ps-alerta-cabeza">
            <strong>{new Date(a.creado).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' })}</strong>
            <span className={`ps-estado ps-envio-${a.estado}`}>{a.estado === 'pendiente' ? <Clock3 size={13} aria-hidden="true" /> : null} {ENVIO[a.estado]?.split('.')[0]}</span>
          </div>
          <p>{a.personas} {a.personas === 1 ? 'persona' : 'personas'}{a.mensaje ? ` · ${a.mensaje}` : ''} · {a.lat.toFixed(4)}, {a.lon.toFixed(4)}</p>
          {a.seguimiento && <p className="ps-seguimiento"><strong>{SEGUIMIENTO[a.seguimiento.estado]}</strong>{a.seguimiento.nota ? ` · ${a.seguimiento.nota}` : ''}</p>}
          {a.error && a.estado !== 'enviada' && <p className="ps-nota">{a.error}</p>}
          {a.estado !== 'pendiente' && (
            <button type="button" className="enlace ps-borrar" onClick={() => borrarAlerta(a.id)}><Trash2 size={13} aria-hidden="true" /> Quitar de la lista</button>
          )}
        </article>
      ))}
    </section>
  );
}
