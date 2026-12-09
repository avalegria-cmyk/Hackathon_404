# Módulo 4 · Reportes ciudadanos

Microservicio del **módulo 4**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** recibe reportes de eventos (por ejemplo, "la creciente se llevó un puente") y usa un modelo Random Forest entrenado con datos abiertos del ECU 911 para estimar si el reporte es real y confirmar la localidad.

## Modelo de validación

| Carpeta | Qué contiene | ¿Se sube? |
|---|---|---|
| `entrenamiento/` | `entrenamiento_modelo.ipynb` con todo el proceso: problema, datos, limpieza, exploración, comparación de 8 modelos y exportación | Sí |
| `modelo/` | modelo entrenado (`modelo_validacion.joblib`), historial por parroquia, catálogo de parroquias, metadatos y tabla comparativa | Sí |
| `datos-entrenamiento/` | datos crudos del ECU 911 (ene-oct 2026, ~300 MB) | **No** (está en `.gitignore`) |

Los datos del ECU 911 no traen la etiqueta real/falso, así que el modelo estima **qué tan creíble** es un reporte: la probabilidad de que ese tipo de evento ocurra en esa parroquia y ese mes según el historial. Si la probabilidad supera el umbral de su categoría, el reporte queda como `probable`; si no, queda `en_revision` y nunca se rechaza solo. El modelo elegido fue Random Forest (PR-AUC 0,66, ROC-AUC 0,91 en la prueba de agosto a octubre).

Para volver a entrenar, coloca los archivos del ECU 911 en `datos-entrenamiento/` y ejecuta el notebook:

```bash
pip install -r entrenamiento/requirements.txt
```

La sección 8.1 del notebook muestra cómo usar el modelo exportado desde el servicio (`validar_reporte`).

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4004` |
| Prefijo de rutas | `/api/reportes` |
| Servicio en Docker Compose | `modulo-reportes` (perfil `reportes`) |
| Rama de trabajo | `modulo-4-reportes-ciudadanos` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- En el frontend, tu módulo ya tiene su enlace en el menú y hoy muestra una pantalla "en construcción" (`frontend/src/pages/Modulo.jsx`). Cuando tengas la tuya, crea tu componente y conéctalo en `frontend/src/App.jsx`.

## Docker

El `docker-compose.yml` de la raíz ya tiene el bloque `modulo-reportes`. Tú solo agregas un `Dockerfile` en esta carpeta que:

1. Escuche en el puerto de la variable `PORT` (Compose le pasa `4004`).
2. Responda `GET /api/reportes/salud` con 200, para comprobar que está vivo.
3. Corra sin root y no escriba fuera de `/tmp`: el contenedor es de solo lectura. Si necesitas guardar datos, agrega un volumen en tu bloque del compose.

Compose también le pasa `JWT_SECRET` (para validar tokens) y `AUTH_URL` (`http://servicio-auth:4000`).

Para levantar la base con tu módulo:

```bash
docker compose --profile reportes up --build
```

Tu API queda en `http://localhost:8080/api/reportes/...`, porque el Nginx del frontend reenvía esas rutas a tu contenedor.
