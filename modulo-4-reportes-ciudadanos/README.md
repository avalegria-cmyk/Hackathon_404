# Módulo 4 · Reportes ciudadanos

Microservicio del **módulo 4**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** recibe reportes de eventos (por ejemplo, "la creciente se llevó un puente") y usa un modelo Random Forest entrenado con datos abiertos del ECU 911 para estimar si el reporte es real y confirmar la localidad.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4004` |
| Prefijo de rutas | `/api/reportes` |
| Rama de trabajo | `modulo-4-reportes-ciudadanos` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.
