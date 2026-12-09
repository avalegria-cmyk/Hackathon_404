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
            "descripcion", "fecha_evento", "recibido_en", "estado", "probabilidad", "motivo")


class Almacen:
    def __init__(self, ruta: str):
        if ruta != ":memory:":
            Path(ruta).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(ruta, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._db.executescript(ESQUEMA)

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

    @staticmethod
    def _publica(fila: sqlite3.Row) -> dict:
        datos = {k: fila[k] for k in PUBLICAS}
        datos["afectaciones"] = json.loads(datos["afectaciones"])
        datos["personas_en_peligro"] = bool(datos["personas_en_peligro"])
        return datos

    def cerrar(self) -> None:
        self._db.close()
