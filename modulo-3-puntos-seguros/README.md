# Módulo 3 · Puntos seguros

Microservicio del **módulo 3**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** muestra en un mapa los puntos seguros (albergues, zonas altas, puntos de encuentro) y traza la ruta al más cercano cuando se detecta un riesgo.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4003` |
| Prefijo de rutas | `/api/puntos-seguros` |
| Rama de trabajo | `modulo-3-puntos-seguros` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.
