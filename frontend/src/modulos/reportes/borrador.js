// Reporte a medio llenar. Si Android cierra la app mientras la cámara está abierta, al volver se
// recupera el formulario en vez de empezar de cero
const CLAVE = 'reporte:borrador';
const RECIENTE_MS = 30 * 60 * 1000; // solo se reabre solo si se dejó hace menos de 30 min

export const leerBorrador = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE));
  } catch {
    return null;
  }
};

export const guardarBorrador = (borrador) => {
  const datos = { ...borrador, guardado_en: Date.now() };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch {
    // sin espacio (foto grande): se guarda sin la foto
    try { localStorage.setItem(CLAVE, JSON.stringify({ ...datos, foto: null })); } catch { /* sin espacio */ }
  }
};

export const borrarBorrador = () => localStorage.removeItem(CLAVE);

export const hayBorradorReciente = () => {
  const b = leerBorrador();
  return Boolean(b?.paso > 1 && Date.now() - b.guardado_en < RECIENTE_MS);
};
