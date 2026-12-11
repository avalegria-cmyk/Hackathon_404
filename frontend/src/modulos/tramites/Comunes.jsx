import {
  ArrowUp,
  Backpack,
  Ban,
  Camera,
  Car,
  ClipboardCheck,
  FileLock,
  FileText,
  House,
  IdCard,
  Leaf,
  LoaderCircle,
  Map,
  Package,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CATEGORIAS } from './utilidades.js';

// Íconos que el backend indica en el contenido y en las pérdidas
const ICONOS = {
  map: Map,
  backpack: Backpack,
  'file-lock': FileLock,
  users: Users,
  'arrow-up': ArrowUp,
  ban: Ban,
  radio: Radio,
  home: House,
  camera: Camera,
  clipboard: ClipboardCheck,
  'id-card': IdCard,
  car: Car,
  'house-x': House,
  'house-crack': House,
  file: FileText,
  box: Package,
  leaf: Leaf,
  shield: ShieldCheck,
};

export function IconoDato({ nombre, size = 22 }) {
  const Componente = ICONOS[nombre] ?? FileText;
  return <Componente aria-hidden="true" size={size} strokeWidth={1.8} />;
}

export function Categoria({ categoria }) {
  return <span className={`tr-categoria tr-cat-${categoria.toLowerCase()}`}>{CATEGORIAS[categoria] ?? categoria}</span>;
}

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <p className="tr-cargando" role="status">
      <LoaderCircle aria-hidden="true" size={18} className="tr-giro" /> {texto}
    </p>
  );
}

export function ErrorCaja({ error }) {
  if (!error) return null;
  return <p className="alert error" role="alert">{error.message ?? 'Ocurrió un error'}</p>;
}
