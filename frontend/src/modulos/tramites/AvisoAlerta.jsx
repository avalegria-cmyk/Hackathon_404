import { useEffect, useState } from 'react';
import { Siren } from 'lucide-react';
import { tramitesApi } from './api.js';

// Consulta cada 30 s si el Módulo 1 envió una alerta y la muestra arriba del módulo
export default function AvisoAlerta({ alVerQueHacer }) {
  const [alerta, setAlerta] = useState(null);

  useEffect(() => {
    let vigente = true;
    const consultar = () =>
      tramitesApi.alertaActiva().then(
        (r) => vigente && setAlerta(r?.alerta ?? null),
        () => vigente && setAlerta(null),
      );
    consultar();
    const intervalo = setInterval(consultar, 30_000);
    return () => {
      vigente = false;
      clearInterval(intervalo);
    };
  }, []);

  if (!alerta) return null;
  return (
    <div role="alert" className={`tr-aviso tr-nivel-${alerta.nivel.toLowerCase()}`}>
      <Siren aria-hidden="true" size={22} />
      <p>
        Alerta {alerta.nivel.toLowerCase()} · {alerta.zona}: {alerta.mensaje}
      </p>
      <button type="button" className="button button-secondary" onClick={alVerQueHacer}>
        ¿Qué hago ahora?
      </button>
    </div>
  );
}
