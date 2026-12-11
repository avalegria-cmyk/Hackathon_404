import { useEffect, useState } from 'react';
import { ListChecks, Plus, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { leerSesion } from '../../api.js';
import Encabezado from '../../components/Encabezado.jsx';
import { alCambiar, leerReportes, sincronizar } from './cola.js';
import PanelOperador from './PanelOperador.jsx';
import PanelSos from './PanelSos.jsx';
import FormularioReporte from './FormularioReporte.jsx';
import MisReportes from './MisReportes.jsx';
import './reportes.css';

// Módulo 4 · Reportes ciudadanos. Pensado primero para celular (la APK Android)
export default function Reportes({ modulo, sosAbierto, alCerrarSos }) {
  const [vista, setVista] = useState('nuevo');
  const [reportes, setReportes] = useState(leerReportes);
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  const [formulario, setFormulario] = useState(0); // cambia la key para empezar un reporte limpio

  useEffect(() => {
    const refrescar = () => setReportes(leerReportes());
    const conectado = () => { setEnLinea(true); sincronizar(); };
    const desconectado = () => setEnLinea(false);
    const quitar = alCambiar(refrescar);
    window.addEventListener('online', conectado);
    window.addEventListener('offline', desconectado);
    sincronizar();
    return () => {
      quitar();
      window.removeEventListener('online', conectado);
      window.removeEventListener('offline', desconectado);
    };
  }, []);

  const esOperador = ['OPERADOR', 'ADMIN'].includes(leerSesion()?.usuario?.rol);
  const pendientes = reportes.filter((r) => r.envio.estado === 'pendiente').length;
  const nuevo = () => { setFormulario((n) => n + 1); setVista('nuevo'); };

  return (
    <>
      <Encabezado icono={modulo.icono} titulo={modulo.nombre} />

      {vista !== 'panel' && <PanelSos sosAbierto={sosAbierto} alCerrarSos={alCerrarSos} />}

      <div className="reportes-barra">
        <div className={`acceso-pestanas reportes-pestanas ${esOperador ? 'tres' : ''}`} role="tablist" aria-label="Reportes">
          <button type="button" role="tab" aria-selected={vista === 'nuevo'} className={vista === 'nuevo' ? 'activa' : ''} onClick={nuevo}>
            <Plus size={16} aria-hidden="true" /> Nuevo reporte
          </button>
          <button type="button" role="tab" aria-selected={vista === 'mis'} className={vista === 'mis' ? 'activa' : ''} onClick={() => setVista('mis')}>
            <ListChecks size={16} aria-hidden="true" /> Mis reportes
            {pendientes > 0 && <span className="pestana-contador" aria-label={`${pendientes} pendientes`}>{pendientes}</span>}
          </button>
          {esOperador && (
            <button type="button" role="tab" aria-selected={vista === 'panel'} className={vista === 'panel' ? 'activa' : ''} onClick={() => setVista('panel')}>
              <ShieldCheck size={16} aria-hidden="true" /> Panel del operador
            </button>
          )}
        </div>
        <span className={`conexion ${enLinea ? 'en-linea' : 'sin-linea'}`}>
          {enLinea ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
          {enLinea ? 'En línea' : 'Sin conexión: se guardará en el celular'}
        </span>
      </div>

      {vista === 'nuevo' && <FormularioReporte key={formulario} alVerMisReportes={() => setVista('mis')} />}
      {vista === 'mis' && <MisReportes reportes={reportes} alNuevo={nuevo} />}
      {vista === 'panel' && esOperador && <PanelOperador />}
    </>
  );
}
