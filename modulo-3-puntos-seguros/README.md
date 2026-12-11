# Módulo 3 · Puntos seguros

Microservicio del **módulo 3** (Node 24+, sin dependencias externas).

**Qué hace:** muestra en un mapa los lugares seguros: albergues, comités comunitarios, voluntarios, bodegas, puntos de encuentro y zonas altas. Con "¿Qué hay cerca de mí?" recomienda el más cercano y traza la ruta para llegar. Tiene además un botón SOS que puede llegar por la red mesh. Funciona **con y sin internet**.

**Por ahora la pantalla muestra solo los albergues calificados para el fenómeno El Niño (684 de los 1127).** Los comités, voluntarios, bodegas, zonas altas y otros eventos siguen en la API, pero no se muestran.

La pantalla sigue el diseño del visor "Alístate Ecuador" de la SNGR: a la izquierda el resumen de la zona (albergues aptos, con recomendaciones y llenos), al centro el mapa con grupos naranjas con su número y a la derecha la búsqueda, "¿Qué hay cerca de mí?", los filtros de provincia, cantón y parroquia, los contadores y las capas.

## Acuerdos con la base

| Dato | Valor |
|------|-------|
| Puerto | `4003` |
| Prefijo de rutas | `/api/puntos-seguros` |
| Servicio en Docker Compose | `modulo-puntos-seguros` (perfil `puntos-seguros`), con el volumen `datos-puntos` en `/app/datos` |
| Rama de trabajo | `modulo-3-puntos-seguros` |
| Frontend | `frontend/src/modulos/puntos-seguros/` (conectado en `App.jsx`) |

```bash
docker compose --profile puntos-seguros up --build
```

Sin Docker:

```bash
cd modulo-3-puntos-seguros
cp .env.example .env      # pon el mismo JWT_SECRET de servicio-auth
npm start
npm test
```

## Datos

- `semilla/albergues-sngr-2016.json`: los **1127 albergues** del *Listado nacional de albergues y refugios* de la SNGR (corte 14/07/2016), extraídos del PDF con `scripts/extraer_pdf.py`.
- El PDF **no trae coordenadas**. `scripts/geolocalizar.py` cruza provincia, cantón y parroquia con `modulo-4-reportes-ciudadanos/modelo-2/parroquias.csv` y pone cada albergue en el punto de referencia de su parroquia, o de la cabecera cantonal si la parroquia no aparece. Cada punto lleva `precision` y la pantalla avisa que la ubicación es **aproximada**.
- Se dejaron fuera los nombres de los responsables y sus celulares: el repositorio es público.
- Un **operador** puede corregir la ubicación de un albergue tocando el mapa (queda como `verificada`) y marcarlo como lleno o cerrado.
- **Comités comunitarios, voluntarios, bodegas, puntos de encuentro y zonas altas:** no hay un listado público con coordenadas. Un operador los agrega desde el mapa, o un administrador importa una capa (ver `POST /importar`).

### Regla del punto recomendado

1. El albergue disponible más cercano, si está a menos de `RADIO_ALBERGUE_KM` (15 km por defecto) y sirve para el tipo de emergencia.
2. **Si no hay albergue cerca, el comité comunitario más cercano**, porque conoce las zonas seguras del sector.
3. Si tampoco hay comité, la zona alta o el punto de encuentro más cercano.
4. Si solo queda un albergue lejano, se muestra con el aviso de buscar primero una zona alta.

El frontend aplica la misma regla sin conexión, con la lista guardada en el celular.

## API (`/api/puntos-seguros/...`)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /salud` | todos | Estado del servicio |
| `GET /capas`, `GET /catalogo` | todos | Tipos de punto, eventos y la fuente de los datos |
| `GET /puntos` | todos | Todos los puntos (`?tipo=albergue,comite_comunitario&provincia=&canton=&parroquia=&evento=`) |
| `GET /puntos/:id` | todos | Un punto |
| `GET /resumen` | todos | Conteos por tipo y capacidad |
| `GET /cercanos?lat=&lon=&evento=` | todos | Punto recomendado con su motivo, más los albergues, comités y zonas cercanas. **El módulo 1 lo llama cuando detecta un riesgo.** |
| `GET /ruta?desde=lat,lon&hasta=lat,lon&modo=pie` | todos | Ruta por calles (OSRM). Sin internet responde una línea recta con distancia, rumbo y tiempo a pie |
| `GET /teselas/:z/:x/:y.png` | todos | Mapa base: primero `ecuador.mbtiles`, luego la copia guardada, luego el servidor de teselas (y se guarda la copia) |
| `POST /puntos` | operador | Crea un comité, voluntario, bodega, punto de encuentro o zona alta |
| `PATCH /puntos/:id` | operador | Corrige la ubicación o cambia el estado (`activo`, `lleno`, `cerrado`) |
| `POST /importar` | admin | Importa una capa GeoJSON (por ejemplo, de OpenStreetMap con Overpass: `emergency=assembly_point`, `social_facility=shelter`) o un CSV con `lat` y `lon` |
| `POST /sos` | todos (con límite por IP) | Alerta SOS directa |
| `POST /sos/relevo` | todos (con límite) | Lote de alertas que llegaron por la red mesh |
| `GET /sos/:id` | quien tiene el id | Estado de su alerta (nueva, en camino, atendida) |
| `GET /sos`, `PATCH /sos/:id` | operador | Ver y atender alertas |

## Sin internet

- **Datos:** la lista de puntos se guarda en el celular. "¿Qué hay cerca de mí?" y la dirección al punto seguro funcionan sin señal.
- **Mapa:** en "Mapa sin conexión" se guarda la zona visible del mapa en el celular. En el servidor, si se pone `datos/ecuador.mbtiles` en el volumen, el mapa sale de ese archivo. La política de `tile.openstreetmap.org` no permite descargar zonas grandes: para todo el país usen un MBTiles de una fuente que lo permita. `npm run teselas` solo baja zonas pequeñas.
- **Ruta:** sin internet se dibuja una línea recta punteada con la distancia, el rumbo y el tiempo a pie.
- **SOS:** se guarda en el celular y se reenvía solo cuando vuelve la señal.

## Red mesh (SOS)

La web no puede hablar directamente con otros celulares. El relevo lo hace la **APK** (Bluetooth o Wi-Fi Direct). Este servicio ya recibe los paquetes en `/sos/relevo` y aplica estas precauciones:

- `id` UUID: el mismo paquete puede llegar por varios caminos y se guarda una sola vez.
- `ttl` (máximo 8 saltos) y `saltos`: un celular no retransmite cuando se llega al límite.
- Vigencia de 6 horas: una alerta más vieja se descarta.
- `huella` SHA-256 de los datos originales: si un celular del camino cambia la ubicación, la huella no coincide y se rechaza. Detecta cambios, pero **no prueba quién la envió**: se marca `verificada` solo si llegó con un token válido.
- Sin datos personales: solo ubicación, número de personas y un mensaje corto.
- Límite de tamaño y de envíos por IP.

## Variables (`.env.example`)

`JWT_SECRET`, `PORT`, `TESELAS_URL` (vacío = solo mapa local), `OSRM_URL` (vacío = solo línea recta) y `RADIO_ALBERGUE_KM`.
