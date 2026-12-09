/** Especificación OpenAPI 3 del microservicio. Se sirve en /api/tramites/docs */
const perdidaEnum = [
  'cedula',
  'licencia',
  'vivienda_destruida',
  'vivienda_danada',
  'escrituras',
  'enseres',
  'cultivos',
  'bienes_asegurados',
];

const faseParam = {
  name: 'fase',
  in: 'query',
  schema: { type: 'string', enum: ['ANTES', 'DURANTE', 'DESPUES'] },
};

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'tramites-service – Módulo 2: Guía Legal y Trámites Post-Desastre',
    version: '1.0.0',
    description:
      'Microservicio del Sistema Integral de Alerta Temprana (Equipo Hackathon 404). Capacitación antes/durante/después, catálogo de trámites, mapa de instituciones en Santo Domingo de los Tsáchilas y asistente que arma un plan personalizado.',
  },
  servers: [{ url: '/api/tramites' }],
  tags: [
    { name: 'Salud' },
    { name: 'Capacitación' },
    { name: 'Trámites' },
    { name: 'Instituciones' },
    { name: 'Asistente' },
    { name: 'Alertas (integración Módulo 1)' },
    { name: 'Admin (JWT)' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT del servicio-auth (HS256)' },
      serviceKey: { type: 'apiKey', in: 'header', name: 'x-service-key' },
    },
  },
  paths: {
    '/salud': { get: { tags: ['Salud'], summary: 'Estado del servicio y de la base de datos', responses: { 200: { description: 'OK' } } } },
    '/capacitacion': {
      get: { tags: ['Capacitación'], summary: 'Tarjetas de capacitación por fase', parameters: [faseParam], responses: { 200: { description: 'Lista' } } },
    },
    '/capacitacion/quiz': {
      get: { tags: ['Capacitación'], summary: 'Preguntas del quiz (sin respuestas)', parameters: [faseParam], responses: { 200: { description: 'Lista' } } },
    },
    '/capacitacion/quiz/evaluar': {
      post: {
        tags: ['Capacitación'],
        summary: 'Califica el quiz en el servidor',
        requestBody: {
          content: {
            'application/json': {
              example: { respuestas: [{ preguntaId: 1, opcion: 0 }, { preguntaId: 2, opcion: 1 }] },
            },
          },
        },
        responses: { 200: { description: 'Resultado con aciertos y explicaciones' } },
      },
    },
    '/catalogo': {
      get: {
        tags: ['Trámites'],
        summary: 'Lista de trámites',
        parameters: [
          { name: 'categoria', in: 'query', schema: { type: 'string', enum: ['REGISTRO', 'DOCUMENTOS', 'VIVIENDA', 'PROPIEDAD', 'AYUDA_ECONOMICA', 'AGRO', 'SEGUROS'] } },
          { name: 'perdida', in: 'query', schema: { type: 'string', enum: perdidaEnum } },
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Búsqueda por texto' },
        ],
        responses: { 200: { description: 'Lista' } },
      },
    },
    '/catalogo/{slug}': {
      get: {
        tags: ['Trámites'],
        summary: 'Detalle de un trámite con requisitos, pasos e instituciones',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' }, example: 'duplicado-cedula' }],
        responses: { 200: { description: 'Trámite' }, 404: { description: 'No existe' } },
      },
    },
    '/perdidas': { get: { tags: ['Trámites'], summary: 'Tipos de pérdida para el asistente', responses: { 200: { description: 'Lista' } } } },
    '/instituciones': {
      get: {
        tags: ['Instituciones'],
        summary: 'Instituciones (para el mapa)',
        parameters: [{ name: 'tramite', in: 'query', schema: { type: 'string' } }],
        responses: { 200: { description: 'Lista' } },
      },
    },
    '/instituciones/cercanas': {
      get: {
        tags: ['Instituciones'],
        summary: 'Oficinas más cercanas a una ubicación',
        parameters: [
          { name: 'lat', in: 'query', required: true, schema: { type: 'number' }, example: -0.2531 },
          { name: 'lng', in: 'query', required: true, schema: { type: 'number' }, example: -79.1735 },
          { name: 'tramite', in: 'query', schema: { type: 'string' }, example: 'certificado-gravamenes' },
          { name: 'limite', in: 'query', schema: { type: 'integer', default: 5 } },
        ],
        responses: { 200: { description: 'Lista ordenada por distancia (km)' } },
      },
    },
    '/instituciones/{slug}': {
      get: { tags: ['Instituciones'], summary: 'Detalle', parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'OK' } } },
    },
    '/asistente/plan': {
      post: {
        tags: ['Asistente'],
        summary: 'Plan personalizado de trámites según lo que perdió',
        requestBody: {
          content: {
            'application/json': {
              example: { perdidas: ['cedula', 'vivienda_destruida', 'escrituras'], lat: -0.2531, lng: -79.1735 },
            },
          },
        },
        responses: { 200: { description: 'Plan ordenado con oficina más cercana' }, 400: { description: 'Datos inválidos' } },
      },
    },
    '/alertas/activa': { get: { tags: ['Alertas (integración Módulo 1)'], summary: 'Alerta vigente y fase sugerida', responses: { 200: { description: 'OK' } } } },
    '/integraciones/alertas': {
      post: {
        tags: ['Alertas (integración Módulo 1)'],
        summary: 'Webhook: el Módulo 1 notifica una alerta',
        security: [{ serviceKey: [] }],
        requestBody: {
          content: {
            'application/json': {
              example: { nivel: 'ROJA', zona: 'San Gabriel del Baba – río Baba', mensaje: 'Crecida del río estimada en 40 minutos', lat: -0.33, lng: -79.25, vigenciaHoras: 6 },
            },
          },
        },
        responses: { 201: { description: 'Alerta registrada' }, 401: { description: 'Clave inválida' } },
      },
    },
    '/integraciones/alertas/{id}/cerrar': {
      patch: {
        tags: ['Alertas (integración Módulo 1)'],
        summary: 'Cierra una alerta',
        security: [{ serviceKey: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } },
      },
    },
    '/admin/me': { get: { tags: ['Admin (JWT)'], summary: 'Usuario autenticado', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' }, 401: { description: 'No autenticado' } } } },
    '/admin/tramites': { post: { tags: ['Admin (JWT)'], summary: 'Crear trámite', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Creado' } } } },
    '/admin/tramites/{slug}': {
      put: { tags: ['Admin (JWT)'], summary: 'Editar trámite', security: [{ bearerAuth: [] }], parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Admin (JWT)'], summary: 'Eliminar trámite', security: [{ bearerAuth: [] }], parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 204: { description: 'Eliminado' } } },
    },
    '/admin/instituciones': { post: { tags: ['Admin (JWT)'], summary: 'Crear institución', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Creada' } } } },
    '/admin/instituciones/{slug}': {
      put: { tags: ['Admin (JWT)'], summary: 'Editar institución', security: [{ bearerAuth: [] }], parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Admin (JWT)'], summary: 'Eliminar institución', security: [{ bearerAuth: [] }], parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 204: { description: 'Eliminada' } } },
    },
  },
};
