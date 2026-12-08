# Hackathon 404 — Sistema de Alerta Temprana y Gestión de Riesgos

Propuesta completa: [docs/Propuesta_Hackathon_404_APA7.pdf](docs/Propuesta_Hackathon_404_APA7.pdf)

| Rama | Módulo |
|------|--------|
| `modulo-1-alerta-temprana` | Alerta temprana por crecida de ríos (ESP32 + GPS, INAMHI, mapa de ríos, Random Forest) |
| `modulo-2-tramites-legales` | Capacitación y mapa de trámites legales post-desastre |
| `modulo-3-puntos-seguros` | Mapa de puntos seguros y rutas de evacuación |
| `modulo-4-reportes-ciudadanos` | Reportes ciudadanos validados con Random Forest (datos ECU 911) |

Cada integrante trabaja en su rama y se integra a `main` mediante pull request.

## Estructura

```
frontend/                      Interfaz web (React + Vite): inicio, login/registro, pantalla de carga y menú
servicio-auth/                 Microservicio de autenticación: registro, inicio de sesión y JWT (Node, sin dependencias)
modulo-1-alerta-temprana/      Microservicio del módulo 1 (puerto 4001, /api/alertas)
modulo-2-tramites-legales/     Microservicio del módulo 2 (puerto 4002, /api/tramites)
modulo-3-puntos-seguros/       Microservicio del módulo 3 (puerto 4003, /api/puntos-seguros)
modulo-4-reportes-ciudadanos/  Microservicio del módulo 4 (puerto 4004, /api/reportes)
```

Cada carpeta `modulo-*` tiene un README con su puerto, su prefijo de rutas y los acuerdos para conectarse con la base.

## Cómo levantar la base

Se necesita Node 24 o superior.

1. Servicio de autenticación (puerto 4000):

   ```bash
   cd servicio-auth
   cp .env.example .env
   ```

   Abre `.env` y pon en `JWT_SECRET` un secreto generado con:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

   Luego:

   ```bash
   npm start
   ```

2. Frontend (puerto 5173), en otra terminal:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

3. Abre http://localhost:5173, crea una cuenta y entra.

En desarrollo, Vite reenvía cada prefijo `/api/...` al puerto de su microservicio (ver `frontend/vite.config.js`).

## Tokens para los módulos

`servicio-auth` entrega un JWT estándar (HS256) que dura 30 minutos. El frontend lo manda en cada solicitud como `Authorization: Bearer <token>`. Cada módulo puede validarlo de dos formas:

- con cualquier librería JWT y el mismo `JWT_SECRET`, o
- llamando a `GET /api/auth/perfil` con ese token: responde 200 con el usuario, o 401 si el token no es válido.

## Pruebas

```bash
cd servicio-auth
npm test
```

Cada pull request hacia `main` pasa además por la revisión de seguridad OWASP (Semgrep, Gitleaks y dependencias vulnerables).
