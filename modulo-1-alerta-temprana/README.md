# Módulo 1 · Alerta temprana

Microservicio del **módulo 1**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** ubica al usuario con redundancia (ESP32 con GPS y, como respaldo, el GPS del celular), cruza esa ubicación con los datos del INAMHI y los reportes ciudadanos, traza los ríos en el mapa y emite alertas tempranas por crecidas con un modelo Random Forest.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4001` |
| Prefijo de rutas | `/api/alertas` |
| Servicio en Docker Compose | `modulo-alertas` (perfil `alertas`) |
| Rama de trabajo | `modulo-1-alerta-temprana` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.

## Docker

El `docker-compose.yml` de la raíz ya tiene el bloque `modulo-alertas`. Tú solo agregas un `Dockerfile` en esta carpeta que:

1. Escuche en el puerto de la variable `PORT` (Compose le pasa `4001`).
2. Responda `GET /api/alertas/salud` con 200, para comprobar que está vivo.
3. Corra sin root y no escriba fuera de `/tmp`: el contenedor es de solo lectura. Si necesitas guardar datos, agrega un volumen en tu bloque del compose.

Compose también le pasa `JWT_SECRET` (para validar tokens) y `AUTH_URL` (`http://servicio-auth:4000`).

Para levantar la base con tu módulo:

```bash
docker compose --profile alertas up --build
```

Tu API queda en `http://localhost:8080/api/alertas/...`, porque el Nginx del frontend reenvía esas rutas a tu contenedor.
