# Módulo 1 · Alerta temprana

Microservicio del **módulo 1**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** ubica al usuario con redundancia (ESP32 con GPS y, como respaldo, el GPS del celular), cruza esa ubicación con los datos del INAMHI y los reportes ciudadanos, traza los ríos en el mapa y emite alertas tempranas por crecidas con un modelo Random Forest.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4001` |
| Prefijo de rutas | `/api/alertas` |
| Rama de trabajo | `modulo-1-alerta-temprana` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.
