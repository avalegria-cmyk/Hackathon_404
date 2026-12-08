# Guía del equipo

Cómo trabajamos en este repositorio. Léela antes de tu primer commit.

## 1. Primera vez

1. Acepta la invitación al repositorio (correo o https://github.com/notifications).
2. Clona el repo y entra a tu rama:

   ```bash
   git clone https://github.com/avalegria-cmyk/Hackathon_404.git
   cd Hackathon_404
   git checkout modulo-X-tu-modulo
   ```

   | Módulo | Rama | Carpeta |
   |--------|------|---------|
   | 1 · Alerta temprana | `modulo-1-alerta-temprana` | `modulo-1-alerta-temprana/` |
   | 2 · Trámites | `modulo-2-tramites-legales` | `modulo-2-tramites-legales/` |
   | 3 · Puntos seguros | `modulo-3-puntos-seguros` | `modulo-3-puntos-seguros/` |
   | 4 · Reportes | `modulo-4-reportes-ciudadanos` | `modulo-4-reportes-ciudadanos/` |

3. Levanta la base para ver que todo funciona (ver "Cómo levantar el sistema con Docker" en el [README](README.md)).
4. Lee el README de tu carpeta de módulo: tiene tu puerto, tu prefijo de rutas y lo que debe tener tu `Dockerfile`.

## 2. Trabajo diario

1. Trabaja **solo dentro de la carpeta de tu módulo**. Si necesitas cambiar algo de la base (`frontend/`, `servicio-auth/`, `docker-compose.yml`), avísale al equipo antes, porque esos archivos los compartimos todos.
2. Antes de empezar, trae lo último de `main` a tu rama:

   ```bash
   git pull origin main
   ```

3. Haz commits pequeños con mensaje semántico (sección 3).
4. Sube tu rama:

   ```bash
   git push
   ```

5. Cuando una parte funcione, abre un **pull request de tu rama hacia `main`** en GitHub.

## 3. Commits semánticos

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/). Formato:

```
tipo(alcance): descripción corta en minúscula y en presente
```

| Tipo | Cuándo usarlo | Ejemplo |
|------|---------------|---------|
| `feat` | Algo nuevo que hace el sistema | `feat(alertas): calcular riesgo de crecida por cuenca` |
| `fix` | Corrige un error | `fix(reportes): validar coordenadas fuera de Ecuador` |
| `docs` | Solo documentación | `docs(tramites): explicar requisitos de cada trámite` |
| `style` | Formato o estilos, sin cambiar la lógica | `style(frontend): alinear tarjetas del mapa` |
| `refactor` | Reorganiza código sin cambiar lo que hace | `refactor(puntos-seguros): separar cálculo de rutas` |
| `test` | Pruebas | `test(auth): probar token vencido` |
| `build` | Docker, dependencias, empaquetado | `build(alertas): agregar Dockerfile del módulo` |
| `ci` | GitHub Actions | `ci: agregar pruebas del módulo 4` |
| `chore` | Mantenimiento que no entra en lo anterior | `chore: ignorar archivos temporales` |

El **alcance** es tu módulo (`alertas`, `tramites`, `puntos-seguros`, `reportes`) o la parte de la base (`frontend`, `auth`, `docker`).

Reglas:
- Descripción en presente y sin punto final: "agregar mapa", no "agregué mapa.".
- Un commit = un cambio. Si el mensaje necesita "y", probablemente son dos commits.
- Si el cambio rompe algo que otros usan (por ejemplo, cambias una ruta de tu API), agrega `!`: `feat(alertas)!: cambiar formato de la respuesta`.

## 4. Pull requests

- Siempre de tu rama hacia `main`. Nadie puede subir directo a `main`.
- El título del pull request también es semántico, porque al unirlo queda como el commit en `main`.
- Llena el checklist de seguridad de la plantilla.
- Para poder unirlo deben pasar los 3 checks OWASP:
  - **Semgrep (OWASP Top 10):** busca código inseguro (inyección, XSS, criptografía débil, Dockerfile con root…).
  - **Secretos (Gitleaks):** busca contraseñas, tokens o claves subidas por error.
  - **Dependencias vulnerables:** revisa que las librerías nuevas no tengan fallos conocidos.
- Si un check falla, entra a "Details", corrige en tu rama y vuelve a hacer push: el pull request se actualiza solo.
- Se une con **Squash and merge**.

## 5. Nada privado en el repo

El repositorio es público. **Nunca** subas:

- archivos `.env` (solo `.env.example`, con los valores vacíos o de ejemplo),
- contraseñas, tokens, API keys o el `JWT_SECRET`,
- bases de datos (`.db`, volcados SQL) ni archivos con datos de personas,
- certificados o llaves (`.pem`, `.key`),
- modelos entrenados o datasets pesados sin acordarlo antes.

Antes de cada commit revisa qué vas a subir:

```bash
git status
```

Si necesitas apuntes privados en tu carpeta, nómbralos `algo.local.md`: Git los ignora.

Si subiste algo privado por error, **avisa enseguida**: borrarlo en otro commit no basta, porque queda en el historial y el secreto hay que cambiarlo.
