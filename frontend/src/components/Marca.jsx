import Icon from './Icon.jsx';

export default function Marca() {
  return (
    <span className="brand">
      <span className="brand-mark"><Icon name="alerta-rio" size={21} /></span>
      <span className="brand-name">Alerta <span>Temprana</span></span>
    </span>
  );
}
