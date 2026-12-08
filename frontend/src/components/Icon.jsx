import {
  CircleAlert,
  CircleUserRound,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  House,
  LogIn,
  LogOut,
  MapPinned,
  Megaphone,
  ShieldCheck,
  UserPlus,
  Waves,
  X,
} from 'lucide-react';

// Íconos de la interfaz (misma librería y trazo que el diseño de referencia)
const iconos = {
  alerta: CircleAlert,
  'alerta-rio': Waves,
  close: X,
  eye: Eye,
  'eye-off': EyeOff,
  inicio: House,
  login: LogIn,
  logout: LogOut,
  punto: MapPinned,
  rama: GitBranch,
  registro: UserPlus,
  reporte: Megaphone,
  shield: ShieldCheck,
  tramite: FileText,
  user: CircleUserRound,
};

export default function Icon({ name, size = 18, strokeWidth = 1.8 }) {
  const Componente = iconos[name];
  return <Componente aria-hidden="true" focusable="false" size={size} strokeWidth={strokeWidth} />;
}
