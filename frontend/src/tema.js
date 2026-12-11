// Modo claro u oscuro. Se guarda en localStorage (no en la sesión), así se mantiene al iniciar o cerrar sesión
const CLAVE = 'tema';
const COLOR_BARRA = { claro: '#e7f4fa', oscuro: '#13232b' };

export function temaGuardado() {
  try {
    const t = localStorage.getItem(CLAVE);
    if (t === 'claro' || t === 'oscuro') return t;
  } catch { /* sin almacenamiento: se usa el del sistema */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

export function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[tema]);
}

export function guardarTema(tema) {
  aplicarTema(tema);
  try { localStorage.setItem(CLAVE, tema); } catch { /* se aplica igual en esta visita */ }
}
