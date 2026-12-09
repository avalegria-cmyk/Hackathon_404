import {
  Activity,
  Bridge,
  CircleHelp,
  CloudRainWind,
  Construction,
  Flame,
  House,
  Mountain,
  Sprout,
  Users,
  Waves,
  Zap,
} from 'lucide-react';

// Tipos de evento. Los 4 primeros son las categorías que valida el modelo (modelo-2/metadatos.json);
// sismo y otro llegan siempre al operador como "en revisión"
export const CATEGORIAS = [
  { id: 'inundacion', nombre: 'Inundación', detalle: 'Crecida o desborde', Icono: Waves, tono: 'azul' },
  { id: 'deslizamiento', nombre: 'Deslave', detalle: 'Derrumbe o hundimiento', Icono: Mountain, tono: 'tierra' },
  { id: 'lluvia_fuerte', nombre: 'Lluvia fuerte', detalle: 'Tormenta o vendaval', Icono: CloudRainWind, tono: 'cielo' },
  { id: 'incendio_forestal', nombre: 'Incendio forestal', detalle: 'Fuego en monte o pasto', Icono: Flame, tono: 'fuego' },
  { id: 'sismo', nombre: 'Sismo', detalle: 'Temblor fuerte', Icono: Activity, tono: 'gris' },
  { id: 'otro', nombre: 'Otro', detalle: 'Algo distinto', Icono: CircleHelp, tono: 'gris' },
];

export const AFECTACIONES = [
  { id: 'viviendas', nombre: 'Viviendas', Icono: House },
  { id: 'via', nombre: 'Vía', Icono: Construction },
  { id: 'puente', nombre: 'Puente', Icono: Bridge },
  { id: 'personas', nombre: 'Personas', Icono: Users },
  { id: 'cultivos', nombre: 'Cultivos', Icono: Sprout },
  { id: 'servicios', nombre: 'Luz o agua', Icono: Zap },
];

export const GRAVEDADES = [
  { id: 'leve', nombre: 'Leve', detalle: 'Daños menores' },
  { id: 'moderada', nombre: 'Moderada', detalle: 'Daños visibles' },
  { id: 'grave', nombre: 'Grave', detalle: 'Riesgo para vidas' },
];

export const buscarCategoria = (id) => CATEGORIAS.find((c) => c.id === id);
