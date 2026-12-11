import { useEffect, useState } from 'react';

// La barra se oculta al bajar y vuelve a aparecer en cuanto se sube un poco
export default function useBarraVisible(margen = 80) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let anterior = window.scrollY;
    let pendiente = false;
    const revisar = () => {
      pendiente = false;
      const y = window.scrollY;
      if (Math.abs(y - anterior) < 6) return; // ignora movimientos mínimos
      setVisible(y < anterior || y < margen);
      anterior = y;
    };
    const alMover = () => {
      if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); }
    };
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, [margen]);

  return visible;
}
