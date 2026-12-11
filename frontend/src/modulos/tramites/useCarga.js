import { useCallback, useEffect, useState } from 'react';

// Carga datos al montar y cada vez que cambian las dependencias
export function useCarga(cargar, dependencias) {
  const [estado, setEstado] = useState({ datos: undefined, error: null, cargando: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let vigente = true;
    setEstado((previo) => ({ ...previo, error: null, cargando: true }));
    cargar().then(
      (datos) => vigente && setEstado({ datos, error: null, cargando: false }),
      (error) => vigente && setEstado({ datos: undefined, error, cargando: false }),
    );
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencias, version]);

  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  return { ...estado, recargar };
}
