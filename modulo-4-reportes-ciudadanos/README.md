# Módulo 4 · Reportes ciudadanos

Microservicio del **módulo 4**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** recibe reportes de eventos (por ejemplo, "la creciente se llevó un puente"), los guarda y usa el Modelo 2 (Random Forest) con la lluvia real de los últimos 30 días para estimar qué tan probable es cada reporte. También revisa si el GPS del celular coincide con la parroquia reportada.

## Microservicio

Python 3.12 + FastAPI. El código está en `servicio/` y las pruebas en `test/`.

| Ruta | Qué hace |
|------|----------|
| `GET /api/reportes/salud` | Comprueba que el servicio está vivo |
| `POST /api/reportes/` | Recibe un reporte, con o sin cuenta. Responde `estado` (`probable` o `en_revision`), `probabilidad` y `localidad` (`confirmada`, `no_coincide` o `sin_gps`) |
| `GET /api/reportes/mios` | Reportes de la persona que inició sesión |
| `GET /api/reportes/revision` | Solo `OPERADOR` o `ADMIN`. Reportes por revisar, primero los que tienen personas en peligro y los graves. `?estado=en_revision\|probable\|todos`, `?revisados=true` |
| `PATCH /api/reportes/{id}/revision` | Solo `OPERADOR` o `ADMIN`. Body `{"decision": "confirmado" \| "descartado", "nota": "..."}` |

- La lluvia sale de la API gratuita de NASA POWER para la celda de la parroquia. Si no responde, el reporte queda `en_revision`.
- Sismo y Otro no tienen modelo: quedan siempre `en_revision`.
- **Sin cuenta** (botón "Reportar una emergencia" de la portada): el modelo calcula la probabilidad, pero el reporte queda siempre `en_revision` para que lo decida un operador. Se aceptan 5 reportes sin cuenta cada 10 minutos por dirección IP.
- El modelo nunca rechaza: un operador confirma o descarta desde la pestaña "Panel del operador" (solo la ven las cuentas con rol `OPERADOR` o `ADMIN`; ver "Roles" en el README principal). El ciudadano ve la decisión en "Mis reportes".
- Si el mismo reporte llega dos veces (reintentos o, más adelante, la red mesh), se responde el que ya estaba guardado.

Para correrlo en desarrollo (desde esta carpeta):

```bash
cp .env.example .env
```

Pon en `.env` el mismo `JWT_SECRET` de `servicio-auth/.env`. Luego:

```bash
python3 -m venv .venv
```

```bash
.venv/bin/pip install -r requirements.txt pytest httpx
```

```bash
.venv/bin/uvicorn servicio.servidor:app --port 4004
```

```bash
.venv/bin/python -m pytest test -q
```

## Modelos de validación

Ninguna fuente pública dice si un reporte fue real o falso, así que el modelo estima **qué tan creíble** es: la probabilidad de que ese tipo de evento (inundación, lluvia fuerte, deslizamiento o incendio forestal) ocurra en esa parroquia y ese mes. Si supera el umbral de su categoría, el reporte queda `probable`; si no, queda `en_revision` y nunca se rechaza solo.

| | Modelo 1 | **Modelo 2 (recomendado)** |
|---|---|---|
| Notebook | `entrenamiento/entrenamiento_modelo.ipynb` | `entrenamiento/modelo_2_eventos_lluvia_reportes.ipynb` |
| Carpeta exportada | `modelo/` | `modelo-2/` |
| Datos | ECU 911, ene-oct 2026 | SNGR 2010-2023 (43 mil eventos naturales confirmados) + lluvia diaria NASA POWER + mapas de susceptibilidad del SNGR |
| Prueba | ago-oct 2026 | 2021-2023 y, aparte, reportes del ECU 911 de 2026 |
| Modelo elegido | Random Forest | Random Forest (frente a XGBoost, Gradient Boosting, árbol, regresión logística y Naive Bayes) |
| Inundación (PR-AUC en prueba) | 0,17 | 0,32 |

El Modelo 2 usa la **lluvia del mes**, así que en el servicio hay que pedirla a la API gratuita de NASA POWER (u Open-Meteo) para la celda de la parroquia. La sección 9.1 del notebook muestra cómo validar un reporte con los archivos de `modelo-2/`.

### Datos de entrenamiento (no se suben)

`datos-entrenamiento/` está en `.gitignore`. Para volver a entrenar, coloca ahí:

| Archivo o carpeta | Fuente |
|---|---|
| `incidentes_*.csv / .xlsx` | ECU 911, datos abiertos de incidentes 2026 |
| `sngr_eventos_peligrosos_2010_2023.csv` | SNGR, registro histórico de eventos peligrosos (capa pública `REGISTRO_HISTORICO_EVENTOS_PELIGROSOS` de Esri Ecuador) |
| `lluvia_nasa_power_diaria.csv` | NASA POWER, `PRECTOTCORR` diaria 2010-2026 en celdas de 0,5° |
| `susceptibilidad/inundaciones/`, `susceptibilidad/movimientos_en_masa/` | SNGR, mapas de susceptibilidad (repositorio Alertas Ecuador) |

```bash
python3 -m venv entrenamiento/.venv
```

```bash
entrenamiento/.venv/bin/pip install -r entrenamiento/requirements.txt
```

## Acuerdos para conectarlo con la base

| Dato | Valor |
|------|-------|
| Puerto | `4004` |
| Prefijo de rutas | `/api/reportes` |
| Servicio en Docker Compose | `modulo-reportes` (perfil `reportes`) |
| Rama de trabajo | `modulo-4-reportes-ciudadanos` |

- Las rutas protegidas reciben el token del servicio de autenticación en la cabecera `Authorization: Bearer <token>`.
- No subas contraseñas, tokens ni archivos `.env`: usa un `.env.example` con valores de ejemplo.
- La pantalla del módulo está en `frontend/src/modulos/reportes/`.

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
