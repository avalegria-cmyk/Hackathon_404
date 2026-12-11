import { useState } from 'react';
import Icon from './Icon.jsx';
import { guardarTema, temaGuardado } from '../tema.js';

// Cambia entre modo claro y oscuro; el ícono muestra el modo al que se va a pasar
export default function BotonTema() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.tema || temaGuardado());
  const siguiente = tema === 'oscuro' ? 'claro' : 'oscuro';
  const texto = siguiente === 'oscuro' ? 'Activar modo oscuro' : 'Activar modo claro';

  const cambiar = () => {
    guardarTema(siguiente);
    setTema(siguiente);
  };

  return (
    <button type="button" className="boton-tema" onClick={cambiar} title={texto} aria-label={texto}>
      <Icon name={siguiente === 'oscuro' ? 'luna' : 'sol'} size={18} />
    </button>
  );
}
