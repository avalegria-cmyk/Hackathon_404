# Módulo 1 · Alerta temprana

Microservicio del **módulo 1**. Esta carpeta es del integrante a cargo del módulo: elige aquí el lenguaje, el framework y la estructura que prefieras.

**Qué hace:** ubica al usuario con redundancia (ESP32 con GPS y, como respaldo, el GPS del celular), cruza esa ubicación con los datos del INAMHI y los reportes ciudadanos, traza los ríos en el mapa y emite alertas tempranas por crecidas con un modelo Random Forest.

## Cómo funciona hoy

El riesgo se calcula **por cuenca hidrográfica** (268 cuencas de Ecuador, HydroBASINS nivel 8) con datos en tiempo real y reglas claras. Más adelante, el Random Forest entrenado con las inundaciones del SNGR reemplaza los umbrales de lluvia.

| Señal | Fuente | Se actualiza |
|---|---|---|
| Lluvia de los 3 días pasados, hoy y 2 días de pronóstico | [Open-Meteo](https://open-meteo.com/) | cada hora |
| Lluvia acumulada aguas arriba (la cuenca y todas las que drenan hacia ella) | Open-Meteo + red de HydroBASINS | cada hora |
| Caudal del río hasta 3 días adelante frente a su valor normal | [Open-Meteo Flood API](https://open-meteo.com/en/docs/flood-api) (GloFAS, Copernicus) | cada 6 horas |
| Crecida que viene de aguas arriba | red de cuencas: si una cuenca de arriba está en riesgo alto, la de abajo queda al menos en medio | con cada cálculo |
| Reportes ciudadanos de las últimas 48 horas | módulo 4 (`GET /api/reportes/mapa`, sin datos personales) | cada 2 minutos |

El servicio recalcula solo cada 2 minutos aunque nadie tenga el mapa abierto. Si una fuente falla, sigue con las demás y lo indica en `fuentes`.

La ubicación del usuario llega hoy del GPS del celular o del navegador. Cuando el ESP32 con GPS esté listo, enviará su posición al mismo cálculo (`/api/alertas/mi-zona`).

### Rutas

| Ruta | Qué devuelve |
|---|---|
| `GET /api/alertas/salud` | estado del servicio |
| `GET /api/alertas/capas/cuencas` | polígonos de las cuencas (GeoJSON) |
| `GET /api/alertas/capas/rios` | ríos principales (GeoJSON) |
| `GET /api/alertas/riesgo` | nivel de cada cuenca (bajo, medio, alto), sus motivos, las fuentes usadas y los reportes recientes |
| `GET /api/alertas/mi-zona?lat=&lon=` | riesgo y aviso para la cuenca donde está la persona |

Las alertas son públicas: no piden cuenta.

### Capas del mapa

`capas/` se genera con `entrenamiento/preparar_capas.py` a partir de [HydroRIVERS](https://hydrosheds.org/page/hydrorivers) y [HydroBASINS](https://hydrosheds.org/page/hydrobasins). Los archivos crudos van en `datos-entrenamiento/`, que no se sube al repositorio.

### Desarrollo

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt pytest httpx
.venv/bin/python -m pytest test
REPORTES_URL=http://localhost:4004 .venv/bin/uvicorn servicio.servidor:app --port 4001
```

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

El `Dockerfile` corre sin root y no escribe en disco: todo se guarda en memoria. Para levantar la base con el módulo y los reportes ciudadanos:

```bash
docker compose --profile alertas --profile reportes up --build
```

Tu API queda en `http://localhost:8080/api/alertas/...`, porque el Nginx del frontend reenvía esas rutas a tu contenedor.
