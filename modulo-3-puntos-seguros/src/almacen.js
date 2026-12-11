import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

// Capas del mapa, igual que en el visor "Alístate Ecuador" de la SNGR
export const TIPOS = {
  albergue: 'Lugar calificado para alojamiento temporal',
  comite_comunitario: 'Comité comunitario de gestión de riesgos',
  punto_encuentro: 'Punto de encuentro',
  zona_alta: 'Zona alta / zona segura',
  bodega: 'Bodega de asistencia humanitaria',
  voluntario: 'Punto de voluntarios de protección civil',
};
export const ESTADOS = ['activo', 'lleno', 'cerrado'];
export const EVENTOS = ['inundacion', 'volcan_cotopaxi', 'volcan_tungurahua', 'otros'];
export const ESTADOS_SOS = ['nueva', 'en_camino', 'atendida', 'descartada'];

const CAMPOS = ['id', 'tipo', 'nombre', 'provincia', 'canton', 'parroquia', 'sector', 'direccion', 'familias', 'personas',
  'calificacion', 'eventos', 'refugio_temporal', 'lat', 'lon', 'precision', 'cod_parroquia', 'estado', 'origen', 'actualizado'];

const aFila = (p) => ({
  ...p,
  eventos: JSON.stringify(p.eventos ?? ['otros']),
  refugio_temporal: p.refugio_temporal ? 1 : 0,
});
const dePunto = (f) => f && ({ ...f, eventos: JSON.parse(f.eventos), refugio_temporal: Boolean(f.refugio_temporal) });
const deSos = (f) => f && ({ ...f, relevos: JSON.parse(f.relevos), cercanos: JSON.parse(f.cercanos) });

export function abrirAlmacen(ruta, rutaSemilla) {
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS puntos (
      id TEXT PRIMARY KEY,
      tipo TEXT NOT NULL,
      nombre TEXT NOT NULL,
      provincia TEXT NOT NULL DEFAULT '',
      canton TEXT NOT NULL DEFAULT '',
      parroquia TEXT NOT NULL DEFAULT '',
      sector TEXT NOT NULL DEFAULT '',
      direccion TEXT NOT NULL DEFAULT '',
      familias INTEGER,
      personas INTEGER,
      calificacion TEXT NOT NULL DEFAULT '',
      eventos TEXT NOT NULL DEFAULT '["otros"]',
      refugio_temporal INTEGER NOT NULL DEFAULT 0,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      precision TEXT NOT NULL DEFAULT 'parroquia',
      cod_parroquia TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'activo',
      origen TEXT NOT NULL DEFAULT 'sngr-2016',
      actualizado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS puntos_tipo ON puntos (tipo);
    CREATE TABLE IF NOT EXISTS sos (
      id TEXT PRIMARY KEY,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      precision_m INTEGER,
      mensaje TEXT NOT NULL DEFAULT '',
      personas INTEGER NOT NULL DEFAULT 1,
      creado TEXT NOT NULL,
      recibido TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      via TEXT NOT NULL DEFAULT 'directo',
      saltos INTEGER NOT NULL DEFAULT 0,
      relevos TEXT NOT NULL DEFAULT '[]',
      usuario_id INTEGER,
      estado TEXT NOT NULL DEFAULT 'nueva',
      nota TEXT NOT NULL DEFAULT '',
      cercanos TEXT NOT NULL DEFAULT '[]',
      actualizado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Consultas preparadas: los datos nunca se concatenan al SQL
  const columnas = CAMPOS.filter((c) => c !== 'actualizado');
  const sentenciaInsertar = db.prepare(`INSERT OR IGNORE INTO puntos (${columnas.join(',')})
    VALUES (${columnas.map((c) => `:${c}`).join(',')})`);
  const VACIO = { sector: '', direccion: '', provincia: '', canton: '', parroquia: '', familias: null, personas: null,
    calificacion: '', refugio_temporal: 0, precision: 'parroquia', cod_parroquia: '' };
  const insertarPunto = { run: (p) => sentenciaInsertar.run(Object.fromEntries(columnas.map((c) => [c, p[c] ?? VACIO[c] ?? null]))) };
  const todos = db.prepare(`SELECT ${CAMPOS.join(',')} FROM puntos ORDER BY id`);
  const porId = db.prepare(`SELECT ${CAMPOS.join(',')} FROM puntos WHERE id = ?`);
  const contar = db.prepare('SELECT COUNT(*) AS n FROM puntos');

  // La primera vez se carga el listado oficial de albergues
  if (contar.get().n === 0 && rutaSemilla) {
    const { puntos } = JSON.parse(readFileSync(rutaSemilla, 'utf8'));
    db.exec('BEGIN');
    for (const p of puntos) insertarPunto.run(aFila({ estado: 'activo', origen: 'sngr-2016', ...p }));
    db.exec('COMMIT');
  }

  let cache = null; // los puntos se leen mucho y cambian poco
  const leerTodos = () => {
    cache ??= todos.all().map(dePunto);
    return cache;
  };

  const insertarSos = db.prepare(`INSERT OR IGNORE INTO sos
    (id, lat, lon, precision_m, mensaje, personas, creado, via, saltos, relevos, usuario_id, cercanos)
    VALUES (:id, :lat, :lon, :precision_m, :mensaje, :personas, :creado, :via, :saltos, :relevos, :usuario_id, :cercanos)`);
  const sosPorId = db.prepare('SELECT * FROM sos WHERE id = ?');
  const sosActivas = db.prepare(`SELECT * FROM sos WHERE estado IN ('nueva', 'en_camino') OR recibido >= datetime('now', '-1 day')
    ORDER BY CASE estado WHEN 'nueva' THEN 0 WHEN 'en_camino' THEN 1 ELSE 2 END, recibido DESC LIMIT 300`);
  const cambiarSos = db.prepare(`UPDATE sos SET estado = ?, nota = ?, actualizado = CURRENT_TIMESTAMP WHERE id = ?`);
  const sumarRelevo = db.prepare(`UPDATE sos SET relevos = ?, saltos = MIN(saltos, ?) WHERE id = ?`);

  return {
    puntos: leerTodos,
    punto: (id) => dePunto(porId.get(id)),
    crearPunto(p) {
      const r = insertarPunto.run(aFila({ origen: 'operador', estado: 'activo', precision: 'verificada', ...p }));
      cache = null;
      return r.changes === 1;
    },
    actualizarPunto(id, cambios) {
      const permitidos = ['nombre', 'direccion', 'sector', 'lat', 'lon', 'precision', 'estado', 'personas', 'familias', 'eventos', 'tipo'];
      const claves = Object.keys(cambios).filter((c) => permitidos.includes(c));
      if (!claves.length) return false;
      const datos = aFila({ ...this.punto(id), ...cambios });
      const sql = `UPDATE puntos SET ${claves.map((c) => `${c} = :${c}`).join(', ')}, actualizado = CURRENT_TIMESTAMP WHERE id = :id`;
      const r = db.prepare(sql).run(Object.fromEntries([...claves.map((c) => [c, datos[c]]), ['id', id]]));
      cache = null;
      return r.changes === 1;
    },
    importar(lista) {
      let nuevos = 0;
      db.exec('BEGIN');
      try {
        for (const p of lista) nuevos += insertarPunto.run(aFila({ estado: 'activo', ...p })).changes;
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      cache = null;
      return nuevos;
    },

    // Alertas SOS. INSERT OR IGNORE: si la misma alerta llega por varios celulares (red mesh), se guarda una sola vez
    guardarSos(s) {
      const nueva = insertarSos.run({
        id: s.id, lat: s.lat, lon: s.lon, precision_m: s.precision_m ?? null, mensaje: s.mensaje ?? '', personas: s.personas ?? 1,
        creado: s.creado, via: s.via ?? 'directo', saltos: s.saltos ?? 0, relevos: JSON.stringify(s.relevos ?? []),
        usuario_id: s.usuario_id ?? null, cercanos: JSON.stringify(s.cercanos ?? []),
      }).changes === 1;
      if (!nueva && s.relevos?.length) {
        // Ya existía: se anotan los celulares nuevos que la retransmitieron y se queda el camino más corto
        const actual = deSos(sosPorId.get(s.id));
        const relevos = [...new Set([...actual.relevos, ...s.relevos])].slice(0, 20);
        sumarRelevo.run(JSON.stringify(relevos), s.saltos, s.id);
      }
      return nueva;
    },
    sos: (id) => deSos(sosPorId.get(id)),
    sosActivas: () => sosActivas.all().map(deSos),
    cambiarSos: (id, estado, nota) => cambiarSos.run(estado, nota, id).changes === 1,
    cerrar: () => db.close(),
  };
}
