import Icon from './Icon.jsx';

// Título de cada sección con su ícono
export default function Encabezado({ icono, kicker, titulo, descripcion, metrica }) {
  return (
    <div className="page-heading">
      <div className="heading-icon"><Icon name={icono} size={23} /></div>
      <div className="heading-copy">
        {kicker && <p className="eyebrow">{kicker}</p>}
        <h1>{titulo}</h1>
        {descripcion && <p className="heading-description">{descripcion}</p>}
      </div>
      {metrica && <div className="heading-metric"><span className="metric-dot" />{metrica}</div>}
    </div>
  );
}
