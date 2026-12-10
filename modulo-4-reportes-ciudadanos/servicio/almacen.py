"""Reportes guardados en SQLite (en Docker vive en un volumen, el resto del contenedor es de solo lectura)."""
import json
import sqlite3
import threading
from pathlib import Path

ESQUEMA = """
CREATE TABLE IF NOT EXISTS reportes (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  usuario_nombre TEXT,
  categoria TEXT NOT NULL,
  gravedad TEXT NOT NULL,
  afectaciones TEXT NOT NULL,
  personas_en_peligro INTEGER NOT NULL,
  cod_parroquia TEXT NOT NULL,
  lat REAL, lon REAL, precision_m REAL, origen_ubicacion TEXT,
  localidad TEXT NOT NULL,
  descripcion TEXT,
  foto TEXT,
  fecha_evento TEXT NOT NULL,
  recibido_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  estado TEXT NOT NULL,
  probabilidad REAL,
  motivo TEXT
);
CREATE INDEX IF NOT EXISTS reportes_usuario ON reportes (usuario_id, recibido_en);
CREATE INDEX IF NOT EXISTS reportes_estado ON reportes (estado, recibido_en);
"""

PUBLICAS = ("id", "categoria", "gravedad", "afectaciones", "personas_en_peligro", "cod_parroquia", "localidad",
            "descripcion", "fecha_evento", "recibido_en", "estado", "probabilidad", "motivo",
            "revision", "revisado_en", "nota_revision")

# Columnas que se agregaron después: se crean solas en bases que ya existían
REVISION = {"revision": "TEXT", "revisado_por": "TEXT", "revisado_en": "TEXT", "nota_revision": "TEXT"}

ORDEN_REVISION = """ORDER BY personas_en_peligro DESC,
  CASE gravedad WHEN 'grave' THEN 0 WHEN 'moderada' THEN 1 ELSE 2 END, recibido_en DESC"""


class Almacen:
    def __init__(self, ruta: str):
        if ruta != ":memory:":
            Path(ruta).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(ruta, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._db.executescript(ESQUEMA)
            existentes = {f["name"] for f in self._db.execute("PRAGMA table_info(reportes)")}
            for columna, tipo in REVISION.items():
                if columna not in existentes:
                    self._db.execute(f"ALTER TABLE reportes ADD COLUMN {columna} {tipo}")
            self._db.commit()

    def buscar(self, id_: str) -> dict | None:
        with self._lock:
            fila = self._db.execute("SELECT * FROM reportes WHERE id = ?", (id_,)).fetchone()
        return self._publica(fila) if fila else None

    def guardar(self, r: dict) -> None:
        with self._lock, self._db:
            self._db.execute(
                """INSERT INTO reportes (id, usuario_id, usuario_nombre, categoria, gravedad, afectaciones,
                   personas_en_peligro, cod_parroquia, lat, lon, precision_m, origen_ubicacion, localidad,
                   descripcion, foto, fecha_evento, estado, probabilidad, motivo)
                   VALUES (:id, :usuario_id, :usuario_nombre, :categoria, :gravedad, :afectaciones,
                   :personas_en_peligro, :cod_parroquia, :lat, :lon, :precision_m, :origen_ubicacion, :localidad,
                   :descripcion, :foto, :fecha_evento, :estado, :probabilidad, :motivo)""",
                {**r, "afectaciones": json.dumps(r["afectaciones"]), "personas_en_peligro": int(r["personas_en_peligro"])},
            )

    def de_usuario(self, usuario_id: str, limite: int = 50) -> list[dict]:
        with self._lock:
            filas = self._db.execute(
                "SELECT * FROM reportes WHERE usuario_id = ? ORDER BY recibido_en DESC LIMIT ?", (usuario_id, limite)
            ).fetchall()
        return [self._publica(f) for f in filas]

    def dueno(self, id_: str) -> str | None:
        with self._lock:
            fila = self._db.execute("SELECT usuario_id FROM reportes WHERE id = ?", (id_,)).fetchone()
        return fila["usuario_id"] if fila else None

    def para_revision(self, estado: str | None, revisados: bool, limite: int = 100) -> list[dict]:
        """Reportes para el operador: primero personas en peligro y los graves. Incluye la foto."""
        condiciones = ["revision IS NOT NULL" if revisados else "revision IS NULL"]
        valores: list = []
        if estado:
            condiciones.append("estado = ?")
            valores.append(estado)
        orden = "ORDER BY revisado_en DESC" if revisados else ORDEN_REVISION
        with self._lock:
            filas = self._db.execute(
                f"SELECT * FROM reportes WHERE {' AND '.join(condiciones)} {orden} LIMIT ?", (*valores, limite)
            ).fetchall()
        return [{**self._publica(f), "foto": f["foto"], "usuario_nombre": f["usuario_nombre"],
                 "lat": f["lat"], "lon": f["lon"], "precision_m": f["precision_m"]} for f in filas]

    def para_mapa(self, desde: str, limite: int = 500) -> list[dict]:
        """Reportes recientes para el mapa público: sin nombre, foto, nota ni descripción. Omite los descartados."""
        with self._lock:
            filas = self._db.execute(
                """SELECT id, categoria, gravedad, personas_en_peligro, cod_parroquia, lat, lon, localidad,
                          recibido_en, estado, revision FROM reportes
                   WHERE recibido_en >= ? AND (revision IS NULL OR revision != 'descartado')
                   ORDER BY recibido_en DESC LIMIT ?""", (desde, limite)).fetchall()
        return [dict(f) for f in filas]

    def revisar(self, id_: str, decision: str, por: str, nota: str | None) -> bool:
        with self._lock, self._db:
            cambio = self._db.execute(
                """UPDATE reportes SET revision = ?, revisado_por = ?, nota_revision = ?,
                   revisado_en = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?""",
                (decision, por, nota, id_),
            )
        return cambio.rowcount == 1

    @staticmethod
    def _publica(fila: sqlite3.Row) -> dict:
        datos = {k: fila[k] for k in PUBLICAS}
        datos["afectaciones"] = json.loads(datos["afectaciones"])
        datos["personas_en_peligro"] = bool(datos["personas_en_peligro"])
        return datos

    def cerrar(self) -> None:
        self._db.close()
