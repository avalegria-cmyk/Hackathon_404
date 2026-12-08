# Módulo 3 · Puntos seguros

Microservicio del **módulo 3**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** muestra en un mapa los puntos seguros (albergues, zonas altas, puntos de encuentro) y traza la ruta al más cercano cuando se detecta un riesgo.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4003` |
| Prefijo de rutas | `/api/puntos-seguros` |
| Servicio en Docker Compose | `modulo-puntos-seguros` (perfil `puntos-seguros`) |
| Rama de trabajo | `modulo-3-puntos-seguros` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.

## Docker

El `docker-compose.yml` de la raíz ya tiene el bloque `modulo-puntos-seguros`. Tú solo agregas un `Dockerfile` en esta carpeta que:

1. Escuche en el puerto de la variable `PORT` (Compose le pasa `4003`).
2. Responda `GET /api/puntos-seguros/salud` con 200, para comprobar que está vivo.
3. Corra sin root y no escriba fuera de `/tmp`: el contenedor es de solo lectura. Si necesitas guardar datos, agrega un volumen en tu bloque del compose.

Compose también le pasa `JWT_SECRET` (para validar tokens) y `AUTH_URL` (`http://servicio-auth:4000`).

Para levantar la base con tu módulo:

```bash
docker compose --profile puntos-seguros up --build
```

Tu API queda en `http://localhost:8080/api/puntos-seguros/...`, porque el Nginx del frontend reenvía esas rutas a tu contenedor.
