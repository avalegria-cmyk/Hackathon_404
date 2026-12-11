/**
 * Datos semilla del Módulo 2 para Santo Domingo de los Tsáchilas (Ecuador).
 *
 * Fuentes revisadas en diciembre de 2026: portal gob.ec (Registro Único de Trámites),
 * reportes SitRep de la SNGR y prensa nacional sobre los bonos de emergencia.
 *
 * IMPORTANTE: las coordenadas son APROXIMADAS (centro urbano de Santo Domingo) y deben
 * confirmarse en OpenStreetMap antes de producción. Las instituciones con
 * `direccionVerificada: false` no tienen dirección confirmada en fuente oficial y la UI
 * lo muestra con una etiqueta "Dirección por confirmar".
 */

export type SeedInstitucion = {
  slug: string;
  nombre: string;
  siglas?: string;
  tipo: string;
  direccion: string;
  telefono?: string;
  horario?: string;
  web?: string;
  enLinea?: boolean;
  lat?: number;
  lng?: number;
  direccionVerificada: boolean;
  coordenadasAproximadas?: boolean;
  nota?: string;
};

export const INSTITUCIONES: SeedInstitucion[] = [
  {
    slug: 'sngr-santo-domingo',
    nombre: 'Secretaría Nacional de Gestión de Riesgos – Oficina Santo Domingo',
    siglas: 'SNGR',
    tipo: 'nacional',
    direccion: 'Edificio SIS ECU 911, Av. Río Toachi y calle José Rodó, Santo Domingo',
    telefono: '02 373 0657',
    web: 'https://www.gestionderiesgos.gob.ec',
    lat: -0.2425,
    lng: -79.1585,
    direccionVerificada: true,
    nota: 'En emergencia llame al 911. La SNGR y la UGR municipal levantan la evaluación de daños (EVIN).',
  },
  {
    slug: 'gad-santo-domingo',
    nombre: 'GAD Municipal de Santo Domingo – Unidad de Gestión de Riesgos y Centro de Atención Ciudadana',
    siglas: 'GADMSD',
    tipo: 'municipal',
    direccion: 'Municipio de Santo Domingo, Av. Quito y Tulcán',
    telefono: '02 383 6320',
    horario: 'Lunes a viernes, 08:00 a 17:00',
    web: 'https://www.santodomingo.gob.ec',
    lat: -0.2531,
    lng: -79.1735,
    direccionVerificada: true,
    nota: 'La Unidad de Gestión de Riesgos (UGR) del GAD activa los equipos de evaluación de daños en el cantón.',
  },
  {
    slug: 'registro-propiedad-santo-domingo',
    nombre: 'Registro de la Propiedad del Cantón Santo Domingo (Matriz)',
    siglas: 'EPMRP-SD',
    tipo: 'municipal',
    direccion: 'Urb. Colegial, Av. Luis A. Valencia y Arturo Borja (diagonal al Colegio Pío XII)',
    horario: 'Lunes a viernes 08:00–17:00; sábados 09:00–13:00',
    web: 'https://servicios.registrodelapropiedadsd.gob.ec',
    lat: -0.2468,
    lng: -79.1662,
    direccionVerificada: true,
  },
  {
    slug: 'registro-civil-santo-domingo',
    nombre: 'Registro Civil – Agencia Santo Domingo',
    siglas: 'DIGERCIC',
    tipo: 'nacional',
    direccion: 'Santo Domingo (confirme la agencia al agendar turno en la Agencia Virtual)',
    horario: 'Lunes a viernes, 08:00 a 17:00',
    web: 'https://apps.registrocivil.gob.ec/portalCiudadano/index.jsf',
    lat: -0.2552,
    lng: -79.1768,
    direccionVerificada: false,
    nota: 'La dirección exacta no está publicada en la ficha del trámite; se elige la agencia al agendar en línea.',
  },
  {
    slug: 'ant-santo-domingo',
    nombre: 'Agencia Nacional de Tránsito – Oficina Santo Domingo',
    siglas: 'ANT',
    tipo: 'nacional',
    direccion: 'Santo Domingo (la agencia se elige al tomar el turno en ant.gob.ec)',
    horario: 'Lunes a viernes, 08:00 a 16:20',
    web: 'https://www.ant.gob.ec',
    lat: -0.2605,
    lng: -79.1640,
    direccionVerificada: false,
  },
  {
    slug: 'mtdh-santo-domingo',
    nombre: 'Ministerio de Trabajo y Desarrollo Humano – Dirección Distrital Santo Domingo',
    siglas: 'MTDH',
    tipo: 'nacional',
    direccion: 'Santo Domingo de los Tsáchilas (confirmar en la línea 1800 002 002)',
    telefono: '1800 002 002',
    lat: -0.2498,
    lng: -79.1702,
    direccionVerificada: false,
    nota: 'Gestiona el Bono de Contingencia. Antes ese bono lo entregaba el MIES/MDH.',
  },
  {
    slug: 'mit-santo-domingo',
    nombre: 'Ministerio de Infraestructura y Tecnología – Unidad desconcentrada (vivienda)',
    siglas: 'MIT',
    tipo: 'nacional',
    direccion: 'Unidad desconcentrada provincial/distrital del MIT (confirmar sede por teléfono)',
    telefono: '593-2-397-4600 ext. 10010',
    horario: 'Lunes a viernes, 08:00 a 16:30',
    web: 'https://www.gob.ec/mit',
    lat: -0.2575,
    lng: -79.1715,
    direccionVerificada: false,
    nota: 'En gob.ec los trámites de subsidio e incentivo de vivienda por emergencia figuran a cargo del MIT.',
  },
  {
    slug: 'mag-santo-domingo',
    nombre: 'Ministerio de Agricultura y Ganadería – Dirección Distrital Santo Domingo',
    siglas: 'MAG',
    tipo: 'nacional',
    direccion: 'Av. Tsáchila y Río Zamora, atrás de la Tribuna de los Tsáchilas',
    web: 'https://www.agricultura.gob.ec',
    lat: -0.2482,
    lng: -79.1610,
    direccionVerificada: true,
    nota: 'Dirección tomada del informe de rendición de cuentas 2022 del MAG; confirmar vigencia.',
  },
  {
    slug: 'banecuador-santo-domingo',
    nombre: 'BanEcuador – Agencia Santo Domingo',
    siglas: 'BanEcuador',
    tipo: 'financiera',
    direccion: 'Santo Domingo (confirmar agencia en banecuador.fin.ec)',
    web: 'https://www.banecuador.fin.ec',
    lat: -0.2540,
    lng: -79.1690,
    direccionVerificada: false,
  },
  {
    slug: 'consejo-judicatura-en-linea',
    nombre: 'Consejo de la Judicatura – Sistema de Documentos Extraviados',
    siglas: 'CJ',
    tipo: 'judicial',
    direccion: 'Trámite 100% en línea: funcionjudicial.gob.ec → Servicios en línea → Documentos extraviados',
    telefono: '(593) 2 395-3600',
    web: 'https://www.funcionjudicial.gob.ec',
    enLinea: true,
    direccionVerificada: true,
    coordenadasAproximadas: false,
  },
];

export type SeedTramite = {
  slug: string;
  nombre: string;
  descripcion: string;
  categoria: 'REGISTRO' | 'DOCUMENTOS' | 'VIVIENDA' | 'PROPIEDAD' | 'AYUDA_ECONOMICA' | 'AGRO' | 'SEGUROS';
  costo: string;
  modalidad: string;
  duracion?: string;
  prioridad: number;
  requisitos: string[];
  pasos: string[];
  perdidas: string[];
  notas?: string;
  urlOficial?: string;
  fuente: string;
  instituciones: string[];
};

export const TRAMITES: SeedTramite[] = [
  {
    slug: 'registro-afectacion-evin',
    nombre: 'Registro como familia afectada o damnificada (evaluación EVIN)',
    descripcion:
      'Es el primer paso para acceder a cualquier ayuda: la SNGR y la Unidad de Gestión de Riesgos del Municipio evalúan los daños de su vivienda y registran a su familia.',
    categoria: 'REGISTRO',
    costo: 'Gratuito',
    modalidad: 'presencial (en territorio)',
    duracion: 'Durante los días posteriores al evento',
    prioridad: 10,
    requisitos: [
      'Cédula de identidad de los miembros de la familia (si la perdió, igual puede registrarse)',
      'Estar en la vivienda o en el albergue cuando llegue el equipo evaluador',
      'Fotografías de los daños (recomendado)',
    ],
    pasos: [
      'Si hay peligro, llame al 911 y póngase a salvo.',
      'Reporte su caso a la UGR del Municipio de Santo Domingo o a la SNGR.',
      'Espere la visita del equipo de evaluación de daños (EVIN) y entregue la información de su familia.',
      'Pida que le indiquen cómo quedó calificada su vivienda (afectada, inhabitable o colapsada).',
    ],
    perdidas: ['vivienda_destruida', 'vivienda_danada', 'enseres', 'cultivos'],
    notas:
      'Los bonos de emergencia NO tienen inscripción abierta: solo reciben los hogares identificados por la SNGR en este registro.',
    urlOficial: 'https://www.gestionderiesgos.gob.ec',
    fuente: 'SitRep provinciales SNGR Santo Domingo 2025; prensa nacional sobre Bono de Contingencia 2026',
    instituciones: ['sngr-santo-domingo', 'gad-santo-domingo'],
  },
  {
    slug: 'constancia-documentos-extraviados',
    nombre: 'Constancia de documentos extraviados',
    descripcion:
      'Deja constancia oficial de que perdió su cédula, licencia u otros documentos, para respaldarse si alguien intenta usarlos.',
    categoria: 'DOCUMENTOS',
    costo: 'Sin costo',
    modalidad: 'en línea',
    duracion: 'Inmediato',
    prioridad: 20,
    requisitos: ['Número de cédula', 'Datos de los documentos perdidos', 'Correo electrónico'],
    pasos: [
      'Ingrese a funcionjudicial.gob.ec.',
      'Vaya a "Servicios en línea" → "Documentos extraviados".',
      'Elija la pestaña "Registro de documentos" y llene el formulario.',
      'Descargue e imprima la constancia.',
    ],
    perdidas: ['cedula', 'licencia'],
    urlOficial: 'https://www.gob.ec/cj/tramites/sistema-documentos-extraviados-formulario-constancia',
    fuente: 'gob.ec – Consejo de la Judicatura',
    instituciones: ['consejo-judicatura-en-linea'],
  },
  {
    slug: 'duplicado-cedula',
    nombre: 'Duplicado de cédula de identidad',
    descripcion: 'Reposición de la cédula perdida o destruida. Sin cédula no podrá cobrar bonos ni hacer otros trámites.',
    categoria: 'DOCUMENTOS',
    costo: 'USD 16,00 (gratis con carné CONADIS del 30% o más)',
    modalidad: 'mixta (pago y solicitud en línea, retiro en agencia)',
    duracion: 'Desde pocas horas en agencias habilitadas; puede tardar más según demanda',
    prioridad: 30,
    requisitos: [
      'Ser mayor de 18 años',
      'Tener la última cédula en formato vigente (si no, se hace renovación)',
      'Pago del servicio en la Agencia Virtual o en bancos autorizados',
    ],
    pasos: [
      'Ingrese a la Agencia Virtual del Registro Civil y cree su usuario.',
      'Seleccione "Duplicado de cédula" y el motivo.',
      'Pague en línea y elija la agencia de Santo Domingo para retirar.',
      'Retire su cédula en la agencia seleccionada.',
    ],
    perdidas: ['cedula'],
    urlOficial: 'https://www.gob.ec/dgrcic/tramites/emision-duplicado-cedula-identidad-0',
    fuente: 'gob.ec – Registro Civil (DIGERCIC)',
    instituciones: ['registro-civil-santo-domingo'],
  },
  {
    slug: 'duplicado-licencia',
    nombre: 'Duplicado de licencia de conducir',
    descripcion: 'Reposición de la licencia vigente por pérdida, robo o deterioro.',
    categoria: 'DOCUMENTOS',
    costo: 'USD 26,00 + comisión bancaria',
    modalidad: 'mixta (turno en línea, retiro presencial)',
    prioridad: 40,
    requisitos: ['Cédula de identidad', 'Licencia vigente (la deteriorada, si es el caso)', 'Turno impreso de la ANT'],
    pasos: [
      'Tome un turno en www.ant.gob.ec (Licencias de conducir → Duplicado).',
      'Pague y escoja fecha y agencia de retiro en Santo Domingo.',
      'Acuda en la fecha del turno con su cédula.',
    ],
    perdidas: ['licencia'],
    urlOficial: 'https://www.gob.ec/ant/tramites/emision-duplicado-licencia-profesional-no-profesional',
    fuente: 'gob.ec – Agencia Nacional de Tránsito (cuadro tarifario 2024)',
    instituciones: ['ant-santo-domingo'],
  },
  {
    slug: 'reclamo-seguro-privado',
    nombre: 'Reclamo a su aseguradora (casa o vehículo)',
    descripcion: 'Si tiene póliza, debe avisar el siniestro a tiempo para no perder la cobertura.',
    categoria: 'SEGUROS',
    costo: 'Según su póliza (puede haber deducible)',
    modalidad: 'mixta',
    duracion: 'Aviso dentro de 5 días hábiles',
    prioridad: 25,
    requisitos: ['Número de póliza', 'Fotos y videos de los daños', 'Facturas de gastos de emergencia'],
    pasos: [
      'Tome fotos y videos de los daños y del nivel que alcanzó el agua.',
      'Avise a la aseguradora o a su bróker dentro de los 5 días hábiles.',
      'Conserve los bienes dañados hasta que pase el perito.',
    ],
    perdidas: ['bienes_asegurados'],
    notas: 'Verifique en su póliza que la inundación sea un riesgo cubierto y cuál es el deducible.',
    fuente: 'Código de Comercio (plazo de aviso); El Comercio, guía de seguros ante inundaciones',
    instituciones: [],
  },
  {
    slug: 'siniestro-seguro-agricola',
    nombre: 'Aviso de siniestro del seguro agrícola',
    descripcion: 'Para productores con cultivos asegurados (crédito BanEcuador o programa del MAG) afectados por inundación.',
    categoria: 'AGRO',
    costo: 'Gratuito',
    modalidad: 'presencial',
    prioridad: 35,
    requisitos: [
      'Cédula original y copia',
      'Formulario de siniestro del seguro agrícola',
      'Facturas de los insumos del cultivo afectado',
    ],
    pasos: [
      'Acérquese a BanEcuador o a la Dirección Distrital del MAG lo antes posible.',
      'Llene el formulario de aviso de siniestro.',
      'Espere la inspección del perito en su parcela.',
    ],
    perdidas: ['cultivos'],
    fuente: 'El Comercio (cobro del seguro agrícola en BanEcuador); MAG',
    instituciones: ['banecuador-santo-domingo', 'mag-santo-domingo'],
  },
  {
    slug: 'certificado-gravamenes',
    nombre: 'Certificado de gravámenes (historial de su propiedad)',
    descripcion:
      'Prueba que el terreno o la casa son suyos aunque haya perdido las escrituras. Lo piden para los subsidios de vivienda.',
    categoria: 'PROPIEDAD',
    costo: 'USD 7,00 (+ USD 4,00 por linderos, historial de dominio u otros adicionales)',
    modalidad: 'mixta (en línea o presencial)',
    duracion: '24 horas, llega a su correo',
    prioridad: 45,
    requisitos: ['Formulario único de solicitud', 'Pago de la emisión', 'Correo electrónico activo'],
    pasos: [
      'Regístrese en la ventanilla virtual del Registro de la Propiedad de Santo Domingo.',
      'Llene el formulario y pague en línea o por transferencia.',
      'Descargue el certificado del enlace que llega a su correo en 24 horas.',
    ],
    perdidas: ['escrituras', 'vivienda_destruida'],
    urlOficial: 'https://www.gob.ec/epmrp-sd/tramites/emision-certificado-gravamenes-canton-santo-domingo',
    fuente: 'gob.ec – Registro de la Propiedad del Cantón Santo Domingo',
    instituciones: ['registro-propiedad-santo-domingo'],
  },
  {
    slug: 'certificado-bienes',
    nombre: 'Certificado de bienes',
    descripcion: 'Lista los inmuebles inscritos a su nombre en el cantón Santo Domingo.',
    categoria: 'PROPIEDAD',
    costo: 'USD 7,00',
    modalidad: 'mixta (en línea o presencial)',
    prioridad: 46,
    requisitos: ['Formulario único de solicitud', 'Pago de la emisión'],
    pasos: ['Solicite el certificado en línea o en la matriz.', 'Pague y reciba el certificado.'],
    perdidas: ['escrituras'],
    urlOficial: 'https://www.gob.ec/epmrp-sd/tramites/emision-certificado-bienes-canton-santo-domingo',
    fuente: 'gob.ec – Registro de la Propiedad del Cantón Santo Domingo',
    instituciones: ['registro-propiedad-santo-domingo'],
  },
  {
    slug: 'bono-contingencia',
    nombre: 'Bono de Contingencia',
    descripcion:
      'Pago único para familias damnificadas, equivalente al 50% de la canasta familiar vital del mes del evento (USD 303,99 para eventos de octubre de 2026).',
    categoria: 'AYUDA_ECONOMICA',
    costo: 'Gratuito',
    modalidad: 'presencial (cobro en entidades autorizadas)',
    prioridad: 50,
    requisitos: [
      'Estar registrado como damnificado por la SNGR (paso 1)',
      'Cédula de identidad vigente',
    ],
    pasos: [
      'La SNGR deriva su caso al Ministerio de Trabajo y Desarrollo Humano.',
      'El Ministerio valida los requisitos y habilita el pago.',
      'Consulte con su cédula si fue habilitado (canales oficiales o 1800 002 002).',
      'Cobre en las ventanillas autorizadas.',
    ],
    perdidas: ['vivienda_destruida', 'vivienda_danada', 'enseres'],
    notas: 'No es una inscripción abierta. Desconfíe de quien le cobre por "inscribirlo".',
    fuente: 'Teleamazonas, Extra y El Comercio (oct–dic 2026) con datos del MTDH',
    instituciones: ['mtdh-santo-domingo'],
  },
  {
    slug: 'incentivo-arrendamiento',
    nombre: 'Incentivo de arrendamiento por emergencia',
    descripcion:
      'Ayuda para pagar un arriendo temporal si su vivienda quedó colapsada o inhabitable: hasta 1,5 salarios básicos, por un máximo de 3 meses (renovable una vez).',
    categoria: 'VIVIENDA',
    costo: 'Gratuito',
    modalidad: 'presencial',
    prioridad: 55,
    requisitos: [
      'Vivienda calificada como colapsada o inhabitable en zona declarada en emergencia',
      'Declaración responsable firmada (formato del ente rector)',
      'Datos del dueño de la vivienda donde va a vivir y su certificado bancario',
      'Documento que pruebe la propiedad de esa vivienda (escritura, predio, planilla o certificado de gravámenes)',
    ],
    pasos: [
      'Entregue los documentos en la unidad desconcentrada del MIT.',
      'Llene los formularios con el servidor asignado.',
      'Espere la inspección técnica y social y la calificación.',
      'El pago se hace directamente al dueño de la vivienda arrendada.',
    ],
    perdidas: ['vivienda_destruida'],
    urlOficial:
      'https://www.gob.ec/mit/tramites/emision-calificacion-beneficiarios-incentivo-arrendamiento-vivienda-casos-emergencia-desastre-origen-natural-caso-fortuito-fuerza-mayor-0',
    fuente: 'gob.ec – Ministerio de Infraestructura y Tecnología',
    instituciones: ['mit-santo-domingo'],
  },
  {
    slug: 'bono-reparacion-vivienda',
    nombre: 'Bono de reparación de vivienda',
    descripcion:
      'Aprobado por el COE Nacional en noviembre de 2026 para viviendas dañadas por las lluvias: hasta 2 salarios básicos (USD 964), según evaluación técnica.',
    categoria: 'VIVIENDA',
    costo: 'Gratuito',
    modalidad: 'presencial',
    prioridad: 60,
    requisitos: ['Estar registrado como afectado (paso 1)', 'Evaluación técnica de los daños de la vivienda'],
    pasos: [
      'Asegúrese de que su vivienda fue evaluada por la SNGR/UGR.',
      'Espere la evaluación técnica que determina el monto.',
      'Ejecute la reparación; el Estado supervisa que se haga el trabajo.',
    ],
    perdidas: ['vivienda_danada'],
    notas: 'Los requisitos detallados se estaban definiendo a finales de 2026; revise la normativa vigente.',
    fuente: 'Teleamazonas y Primicias (COE Nacional, 3 nov 2026)',
    instituciones: ['mit-santo-domingo', 'sngr-santo-domingo'],
  },
  {
    slug: 'subsidio-vivienda-emergencia',
    nombre: 'Subsidio de vivienda por emergencia (construcción, reconstrucción, reparación o adjudicación)',
    descripcion: 'Para damnificados que no pueden recuperar su vivienda por sus propios medios.',
    categoria: 'VIVIENDA',
    costo: 'Gratuito',
    modalidad: 'presencial o por Quipux',
    prioridad: 70,
    requisitos: [
      'Declaratoria de emergencia y diagnóstico del inmueble afectado',
      'Ficha social de las personas que habitan la vivienda',
      'Certificado de riesgo o equivalente',
      'Documento de propiedad: certificado del Registro de la Propiedad, escritura, adjudicación o sentencia',
      'Certificado de uso de suelo del GAD (si es suelo agrícola)',
      'Declaración responsable firmada',
    ],
    pasos: [
      'Ingrese la documentación en la unidad desconcentrada del MIT.',
      'Complete los formularios con el servidor asignado.',
      'Espere la inspección técnica y social de la vivienda.',
      'Reciba la resolución de calificación como beneficiario.',
    ],
    perdidas: ['vivienda_destruida'],
    notas: 'En asentamientos de hecho se necesita un pronunciamiento del GAD sobre regularización o reubicación.',
    urlOficial:
      'https://www.gob.ec/mit/tramites/emision-calificacion-beneficiarios-subsidios-vivienda-casos-emergencia-desastre-origen-natural-caso-fortuito-fuerza-mayor-construccion-reconstruccion-reparacion-adjudicacion-vivienda-0',
    fuente: 'gob.ec – Ministerio de Infraestructura y Tecnología',
    instituciones: ['mit-santo-domingo'],
  },
];

type SeedContenido = { fase: 'ANTES' | 'DURANTE' | 'DESPUES'; titulo: string; resumen: string; pasos: string[]; icono: string };

export const CAPACITACION: SeedContenido[] = [
  {
    fase: 'ANTES',
    titulo: 'Conozca su riesgo',
    resumen: 'Si vive cerca del río Toachi, el Baba u otro estero, la crecida puede llegar aunque en su barrio no llueva.',
    pasos: [
      'Identifique si su casa está en zona baja o junto a un río.',
      'Revise las alertas del sistema (Módulo 1) y de la SNGR.',
      'Ubique en el mapa el punto seguro más cercano (Módulo 3).',
    ],
    icono: 'map',
  },
  {
    fase: 'ANTES',
    titulo: 'Mochila de emergencia',
    resumen: 'Tenga lista una mochila para 72 horas por cada miembro de la familia.',
    pasos: [
      'Agua embotellada y alimentos que no se dañen.',
      'Linterna, pilas, radio y cargador portátil.',
      'Botiquín y medicinas de uso diario.',
      'Silbato, ropa abrigada y una manta.',
    ],
    icono: 'backpack',
  },
  {
    fase: 'ANTES',
    titulo: 'Proteja sus documentos',
    resumen: 'Perder papeles es lo que más retrasa la recuperación después del desastre.',
    pasos: [
      'Guarde cédulas, escrituras y títulos en una funda plástica sellada.',
      'Saque fotos de todos sus documentos y guárdelas en la nube o en su correo.',
      'Anote el número de póliza de sus seguros, si tiene.',
    ],
    icono: 'file-lock',
  },
  {
    fase: 'ANTES',
    titulo: 'Plan familiar',
    resumen: 'Acuerden qué hará cada uno y dónde se van a encontrar.',
    pasos: [
      'Definan un punto de encuentro fuera de la zona inundable.',
      'Asignen quién ayuda a niños, adultos mayores y personas con discapacidad.',
      'Practiquen la ruta de evacuación.',
    ],
    icono: 'users',
  },
  {
    fase: 'DURANTE',
    titulo: 'Evacúe a zona alta',
    resumen: 'Si llega la alerta o ve que el río crece rápido, no espere: salga hacia un lugar alto.',
    pasos: [
      'Lleve su mochila de emergencia y sus documentos.',
      'Siga la ruta del Módulo 3 al punto seguro más cercano.',
      'Llame al 911 si alguien necesita rescate.',
    ],
    icono: 'arrow-up',
  },
  {
    fase: 'DURANTE',
    titulo: 'No cruce el agua',
    resumen: 'Una corriente de poca altura puede arrastrar a una persona o un vehículo.',
    pasos: [
      'No cruce ríos, puentes ni calles inundadas.',
      'Aléjese de cables eléctricos caídos.',
      'Si puede hacerlo sin riesgo, corte la luz y el gas antes de salir.',
    ],
    icono: 'ban',
  },
  {
    fase: 'DURANTE',
    titulo: 'Infórmese por canales oficiales',
    resumen: 'Evite rumores y cadenas falsas.',
    pasos: [
      'Siga las cuentas de la SNGR, ECU 911 y el Municipio de Santo Domingo.',
      'Reporte lo que ve en el Módulo 4 para ayudar a otros.',
    ],
    icono: 'radio',
  },
  {
    fase: 'DESPUES',
    titulo: 'Regrese solo cuando sea seguro',
    resumen: 'Las autoridades deben confirmar que la vivienda no corre peligro.',
    pasos: [
      'No entre a casas con grietas grandes o paredes inclinadas.',
      'Revise instalaciones eléctricas antes de encender la luz.',
      'Use agua hervida o clorada para beber.',
    ],
    icono: 'home',
  },
  {
    fase: 'DESPUES',
    titulo: 'Documente los daños',
    resumen: 'Las fotos y videos son su respaldo para seguros y ayudas.',
    pasos: [
      'Tome fotos y videos de cada daño antes de limpiar.',
      'Guarde facturas de lo que compre por la emergencia.',
    ],
    icono: 'camera',
  },
  {
    fase: 'DESPUES',
    titulo: 'Regístrese y haga sus trámites',
    resumen: 'Sin el registro de la SNGR no podrá acceder a bonos ni subsidios.',
    pasos: [
      'Solicite la evaluación de daños a la SNGR o la UGR municipal.',
      'Use el Asistente de trámites para saber qué hacer y dónde.',
      'No pague a intermediarios: los bonos y registros son gratuitos.',
    ],
    icono: 'clipboard',
  },
];

type SeedPregunta = { fase: 'ANTES' | 'DURANTE' | 'DESPUES'; enunciado: string; opciones: string[]; correcta: number; explicacion: string };

export const QUIZ: SeedPregunta[] = [
  {
    fase: 'ANTES',
    enunciado: '¿Por qué puede crecer el río aunque en su barrio no esté lloviendo?',
    opciones: [
      'Porque la lluvia fuerte en la parte alta de la cuenca baja por el río',
      'Porque el río siempre crece en la tarde',
      'No es posible que pase',
    ],
    correcta: 0,
    explicacion: 'Fue lo que pasó en San Gabriel del Baba: llovió aguas arriba y la crecida llegó abajo.',
  },
  {
    fase: 'ANTES',
    enunciado: '¿Cuál es la mejor forma de proteger sus documentos?',
    opciones: [
      'Dejarlos en un cajón de la sala',
      'Funda plástica sellada en la mochila y fotos guardadas en la nube',
      'Llevarlos siempre en el bolsillo',
    ],
    correcta: 1,
    explicacion: 'Así resisten el agua y, si se pierden, tiene una copia digital para los trámites.',
  },
  {
    fase: 'DURANTE',
    enunciado: 'La calle está inundada y el agua corre. ¿Qué hace?',
    opciones: ['La cruzo rápido en carro', 'La cruzo agarrado de una cuerda', 'No la cruzo y busco una ruta alta'],
    correcta: 2,
    explicacion: 'Aunque el agua parezca baja, la corriente puede arrastrar a personas y vehículos.',
  },
  {
    fase: 'DURANTE',
    enunciado: '¿A qué número llama si alguien necesita rescate?',
    opciones: ['911', '1800 002 002', '102'],
    correcta: 0,
    explicacion: 'El ECU 911 coordina bomberos, policía y Gestión de Riesgos.',
  },
  {
    fase: 'DESPUES',
    enunciado: '¿Cuál es el primer trámite para recibir el Bono de Contingencia?',
    opciones: [
      'Inscribirse en una página de internet',
      'Ser registrado como damnificado por la SNGR en la evaluación de daños',
      'Pagar a un tramitador',
    ],
    correcta: 1,
    explicacion: 'El bono no tiene inscripción abierta; solo se habilita a quienes la SNGR identificó.',
  },
  {
    fase: 'DESPUES',
    enunciado: 'Perdió las escrituras de su casa. ¿Qué documento prueba que es suya?',
    opciones: ['El certificado de gravámenes del Registro de la Propiedad', 'Una foto de la casa', 'La planilla del teléfono'],
    correcta: 0,
    explicacion: 'El certificado de gravámenes muestra el historial de dominio y se obtiene en línea en 24 horas.',
  },
];
