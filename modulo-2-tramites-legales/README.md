# Módulo 2 · Trámites post-desastre

Microservicio del **módulo 2**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** capacita sobre qué hacer antes, durante y después de un desastre y muestra en un mapa los trámites legales (qué hacer, dónde, requisitos y cómo llegar) para quien perdió su casa, documentos o bienes.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4002` |
| Prefijo de rutas | `/api/tramites` |
| Rama de trabajo | `modulo-2-tramites-legales` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.
