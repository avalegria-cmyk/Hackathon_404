// Los cuatro módulos del sistema. Cada uno es un microservicio con su propia carpeta y rama.
// Para conectar la pantalla real de un módulo, cambia "Pagina" en App.jsx por su componente
export const MODULOS = [
  {
    id: 'alertas',
    numero: 1,
    nombre: 'Alerta temprana',
    icono: 'alerta-rio',
    rama: 'modulo-1-alerta-temprana',
    resumen: 'Crecidas de ríos con datos del INAMHI, sensores ESP32 con GPS y reportes ciudadanos.',
    descripcion: 'Mapa de ríos y cuencas que proyecta una lluvia fuerte aguas arriba sobre las poblaciones de aguas abajo y emite la alerta antes de que llegue la crecida.',
  },
  {
    id: 'tramites',
    numero: 2,
    nombre: 'Trámites y capacitación',
    icono: 'tramite',
    rama: 'modulo-2-tramites-legales',
    resumen: 'Qué hacer antes, durante y después de un desastre, y qué trámites realizar.',
    descripcion: 'Guía legal con un mapa de instituciones: qué trámite corresponde si perdiste tu casa o tus documentos, dónde se hace, qué requisitos piden y cómo llegar.',
  },
  {
    id: 'puntos-seguros',
    numero: 3,
    nombre: 'Puntos seguros',
    icono: 'punto',
    rama: 'modulo-3-puntos-seguros',
    resumen: 'Albergues, zonas altas y puntos de encuentro con la ruta más cercana.',
    descripcion: 'Mapa de puntos seguros registrados. Cuando hay una alerta, muestra el más cercano a tu ubicación y la ruta para llegar.',
  },
  {
    id: 'reportes',
    numero: 4,
    nombre: 'Reportes ciudadanos',
    icono: 'reporte',
    rama: 'modulo-4-reportes-ciudadanos',
    resumen: 'Reporta un evento con unos toques; un modelo Random Forest estima qué tan probable es.',
    descripcion: 'Reporte en 3 pasos que funciona sin conexión. Un modelo entrenado con eventos del SNGR, lluvia y zonas de riesgo estima qué tan probable es cada reporte.',
  },
];
