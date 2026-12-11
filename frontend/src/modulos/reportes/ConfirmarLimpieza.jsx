import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Trash2 } from 'lucide-react';

// Ventana "¿Estás seguro?" antes de limpiar la lista de pedidos de ayuda.
// Un vecino solo los quita de su pantalla; un operador además puede marcarlos atendidos para todos.
export default function ConfirmarLimpieza({ cantidad, esOperador, alLimpiar, alAtenderTodos, alCerrar }) {
  const dialogo = useRef(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const d = dialogo.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  const atenderTodos = async () => {
    setOcupado(true);
    setError('');
    try {
      await alAtenderTodos();
      alCerrar();
    } catch (e) {
      setError(e.message);
      setOcupado(false);
    }
  };

  const plural = cantidad === 1 ? 'el pedido de ayuda' : `los ${cantidad} pedidos de ayuda`;
  return (
    <dialog ref={dialogo} className="sos-confirmar" aria-labelledby="sos-confirmar-titulo" onCancel={alCerrar}>
      <span className="sos-confirmar-icono" aria-hidden="true"><Trash2 size={20} /></span>
      <h2 id="sos-confirmar-titulo">¿Estás seguro de limpiar los registros?</h2>
      <p>
        Se quitará{cantidad === 1 ? '' : 'n'} {plural} de esta lista, solo en este dispositivo.
        Si alguien vuelve a pedir ayuda, aparecerá de nuevo.
      </p>
      {esOperador && (
        <p className="sos-confirmar-nota">
          Como operador también puedes <strong>marcarlos como atendidos</strong>: así dejan de salir para todos los vecinos.
        </p>
      )}
      {error && <p className="sos-alerta" role="alert">{error}</p>}
      <div className="sos-confirmar-botones">
        <button type="button" className="button button-secondary" onClick={alCerrar} disabled={ocupado}>Cancelar</button>
        {esOperador && (
          <button type="button" className="button button-secondary" onClick={atenderTodos} disabled={ocupado}>
            <CircleCheck size={16} aria-hidden="true" /> {ocupado ? 'Guardando…' : 'Marcar todos atendidos'}
          </button>
        )}
        <button type="button" className="button sos-confirmar-limpiar" onClick={() => { alLimpiar(); alCerrar(); }} disabled={ocupado}>
          <Trash2 size={16} aria-hidden="true" /> Sí, limpiar
        </button>
      </div>
    </dialog>
  );
}
