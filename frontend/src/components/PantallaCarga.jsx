import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

const PASOS = ['Verificando tu sesión', 'Cargando los módulos', 'Preparando tu espacio'];

// Pantalla completa mientras se valida la sesión y se arma el espacio de trabajo
export default function PantallaCarga({ nombre }) {
  const [paso, setPaso] = useState(0);

  useEffect(() => {
    const intervalo = setInterval(() => setPaso((p) => Math.min(p + 1, PASOS.length - 1)), 450);
    return () => clearInterval(intervalo);
  }, []);

  return (
    <div className="pantalla-carga" role="status" aria-live="polite">
      <div className="carga-centro">
        <span className="carga-marca"><Icon name="alerta-rio" size={30} /></span>
        <strong>{nombre ? `Hola, ${nombre.split(' ')[0]}` : 'Alerta Temprana'}</strong>
        <span className="carga-paso" key={paso}>{PASOS[paso]}…</span>
        <span className="carga-barra"><span /></span>
      </div>
      <span className="carga-pie">Sistema de alerta temprana y gestión de riesgos</span>
    </div>
  );
}
