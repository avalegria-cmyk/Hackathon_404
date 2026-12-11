# Módulo 2 · Trámites post-desastre

Microservicio del **módulo 2**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** capacita sobre qué hacer antes, durante y después de un desastre y muestra en un mapa los trámites legales (qué hacer, dónde, requisitos y cómo llegar) para quien perdió su casa, documentos o bienes.

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4002` |
| Prefijo de rutas | `/api/tramites` |
| Servicio en Docker Compose | `modulo-tramites` (perfil `tramites`) |
| Rama de trabajo | `modulo-2-tramites-legales` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.

## Docker

El `docker-compose.yml` de la raíz ya tiene el bloque `modulo-tramites`. Tú solo agregas un `Dockerfile` en esta carpeta que:

1. Escuche en el puerto de la variable `PORT` (Compose le pasa `4002`).
2. Responda `GET /api/tramites/salud` con 200, para comprobar que está vivo.
3. Corra sin root y no escriba fuera de `/tmp`: el contenedor es de solo lectura. Si necesitas guardar datos, agrega un volumen en tu bloque del compose.

Compose también le pasa `JWT_SECRET` (para validar tokens) y `AUTH_URL` (`http://servicio-auth:4000`).

Para levantar la base con tu módulo:

```bash
docker compose --profile tramites up --build
```

Tu API queda en `http://localhost:8080/api/tramites/...`, porque el Nginx del frontend reenvía esas rutas a tu contenedor.
Compose inicia también `db-tramites`, espera a que PostgreSQL esté listo y conserva sus datos en el volumen `datos-tramites`. La contraseña interna predeterminada (`tramites-local`) es solo para desarrollo; puedes cambiarla con `TRAMITES_DB_PASSWORD`.

Si el puerto 8080 ya está ocupado, elige otro puerto del equipo anfitrión. En PowerShell:

```powershell
$env:FRONTEND_PORT = "8081"
docker compose --profile tramites up --build
```

En ese caso abre `http://localhost:8081`. Compose conserva `8080` como puerto predeterminado.
