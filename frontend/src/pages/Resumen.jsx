import Encabezado from '../components/Encabezado.jsx';
import Icon from '../components/Icon.jsx';
import { MODULOS } from '../modulos.js';

// Primera sección después de entrar: acceso rápido a los cuatro módulos
export default function Resumen({ nombre, alAbrir }) {
  return (
    <>
      <Encabezado icono="inicio" kicker="ESPACIO DE TRABAJO" titulo={`Hola, ${nombre.split(' ')[0]}`}
        descripcion="Elige un módulo para empezar. Cada uno se está construyendo en su propia rama del repositorio."
        metrica={`${MODULOS.length} módulos`} />
      <ul className="modulos-grid">
        {MODULOS.map((m) => (
          <li key={m.id}>
            <button type="button" className="surface modulo-tarjeta modulo-boton" onClick={() => alAbrir(m.id)}>
              <span className="modulo-icono"><Icon name={m.icono} size={22} /></span>
              <span className="panel-kicker">MÓDULO {m.numero}</span>
              <h3>{m.nombre}</h3>
              <p>{m.resumen}</p>
              <span className="estado-pill"><span /> En construcción</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
