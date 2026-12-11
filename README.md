# Hackathon 404 — Sistema de Alerta Temprana y Gestión de Riesgos

Propuesta completa: [docs/Propuesta_Hackathon_404_APA7.pdf](docs/Propuesta_Hackathon_404_APA7.pdf)

| Rama | Módulo |
|------|--------|
| `modulo-1-alerta-temprana` | Alerta temprana por crecida de ríos (ESP32 + GPS, INAMHI, mapa de ríos, Random Forest) |
| `modulo-2-tramites-legales` | Capacitación y mapa de trámites legales post-desastre |
| `modulo-3-puntos-seguros` | Mapa de puntos seguros y rutas de evacuación |
| `modulo-4-reportes-ciudadanos` | Reportes ciudadanos validados con Random Forest (datos ECU 911) |

Cada integrante trabaja en su rama y se integra a `main` mediante pull request.

**Antes de empezar, lee la [guía del equipo](CONTRIBUTING.md)**: flujo de trabajo, commits semánticos, pull requests y qué no se sube al repo.

## Estructura

```
docker-compose.yml             Levanta todo el sistema; cada módulo tiene su perfil
frontend/                      Interfaz web (React + Vite) servida por Nginx, que también reenvía /api/... a cada servicio
servicio-auth/                 Microservicio de autenticación: registro, inicio de sesión y JWT (Node, sin dependencias)
modulo-1-alerta-temprana/      Microservicio del módulo 1 (puerto 4001, /api/alertas)
modulo-2-tramites-legales/     Microservicio del módulo 2 (puerto 4002, /api/tramites)
modulo-3-puntos-seguros/       Microservicio del módulo 3 (puerto 4003, /api/puntos-seguros)
modulo-4-reportes-ciudadanos/  Microservicio del módulo 4 (puerto 4004, /api/reportes)
```

Cada carpeta `modulo-*` tiene un README con su puerto, su prefijo de rutas y los acuerdos para conectarse con la base.

## Cómo levantar el sistema con Docker

Se necesita Docker Desktop.

Si el puerto 8080 ya está ocupado, puedes usar otro puerto para el frontend, por ejemplo en PowerShell:

```powershell
$env:FRONTEND_PORT = "8081"
docker compose --profile tramites up --build
```

Abre `http://localhost:8081`. Si no defines `FRONTEND_PORT`, se usa `8080`.

1. En la raíz del repo, copia la configuración:

   ```bash
   cp .env.example .env
   ```

2. Abre `.env` y pon en `JWT_SECRET` un secreto generado con:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

3. Levanta la base (frontend y autenticación):

   ```bash
   docker compose up --build
   ```

4. Abre http://localhost:8080.

Cada módulo tiene un perfil que se activa cuando su carpeta ya tiene el `Dockerfile`:

| Perfil | Servicio | Carpeta |
|--------|----------|---------|
| `alertas` | `modulo-alertas` | `modulo-1-alerta-temprana/` |
| `tramites` | `modulo-tramites` | `modulo-2-tramites-legales/` |
| `puntos-seguros` | `modulo-puntos-seguros` | `modulo-3-puntos-seguros/` |
| `reportes` | `modulo-reportes` | `modulo-4-reportes-ciudadanos/` |
| `todos` | los cuatro | |

```bash
docker compose --profile alertas up --build
```

```bash
docker compose --profile todos up --build
```

Solo el frontend publica un puerto (8080). Su Nginx reenvía cada `/api/...` al contenedor que lo atiende, y los servicios se hablan entre sí por nombre (por ejemplo `http://servicio-auth:4000`). Si un módulo no está levantado, sus rutas responden 503 con un mensaje claro.

Los videos de capacitación se sirven desde el volumen Docker `videos-capacitacion`, independiente del contenedor del frontend. Al crearse por primera vez, Docker lo inicializa con los videos incluidos en la imagen; después persiste aunque se reconstruya el frontend. Si reemplazas un video, también debes actualizar el archivo correspondiente dentro del volumen.

## Cómo trabajar sin Docker (desarrollo)

Se necesita Node 24 o superior.

1. Servicio de autenticación (puerto 4000):

   ```bash
   cd servicio-auth
   cp .env.example .env
   ```

   Pon un `JWT_SECRET` en `servicio-auth/.env` (mismo comando de arriba) y luego:

   ```bash
   npm start
   ```

2. Frontend (puerto 5173), en otra terminal:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

3. Abre http://localhost:5173.

En desarrollo, Vite reenvía cada prefijo `/api/...` al puerto de su microservicio (ver `frontend/vite.config.js`).

## Tokens para los módulos

`servicio-auth` entrega un JWT estándar (HS256) que dura 30 minutos. El frontend lo manda en cada solicitud como `Authorization: Bearer <token>`. Cada módulo puede validarlo de dos formas:

- con cualquier librería JWT y el mismo `JWT_SECRET`, o
- llamando a `GET /api/auth/perfil` con ese token: responde 200 con el usuario, o 401 si el token no es válido.

## Roles

Cada cuenta tiene un rol, que viaja dentro del token: `CIUDADANO` (el de toda cuenta nueva), `OPERADOR` (revisa reportes) o `ADMIN`. No hay ninguna ruta web para cambiar roles: se asignan con un comando en el servidor, y la persona debe cerrar sesión y volver a entrar.

```bash
docker compose exec servicio-auth node src/rol.js correo@ejemplo.com OPERADOR
```

Sin Docker, desde `servicio-auth/`:

```bash
npm run rol -- correo@ejemplo.com OPERADOR
```

## Pruebas

```bash
cd servicio-auth
npm test
```

Cada pull request hacia `main` pasa además por la revisión de seguridad OWASP (Semgrep, Gitleaks y dependencias vulnerables).
