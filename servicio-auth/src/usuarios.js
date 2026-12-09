import { DatabaseSync } from 'node:sqlite';

export const ROLES = ['CIUDADANO', 'OPERADOR', 'ADMIN'];

// Base SQLite propia del servicio. Con ':memory:' queda solo en memoria (pruebas)
export function abrirUsuarios(ruta) {
  const db = new DatabaseSync(ruta);
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      correo TEXT NOT NULL UNIQUE,
      contrasena TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'CIUDADANO',
      creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Consultas preparadas: los datos nunca se concatenan al SQL
  const porCorreo = db.prepare('SELECT id, nombre, correo, contrasena, rol FROM usuarios WHERE correo = ?');
  const porId = db.prepare('SELECT id, nombre, correo, rol FROM usuarios WHERE id = ?');
  const insertar = db.prepare('INSERT INTO usuarios (nombre, correo, contrasena) VALUES (?, ?, ?)');
  const actualizarRol = db.prepare('UPDATE usuarios SET rol = ? WHERE correo = ?');

  return {
    buscarPorCorreo: (correo) => porCorreo.get(correo),
    buscarPorId: (id) => porId.get(id),
    crear: (nombre, correo, hash) => Number(insertar.run(nombre, correo, hash).lastInsertRowid),
    // Solo lo usa el comando src/rol.js; no hay ninguna ruta web para cambiar roles
    cambiarRol: (correo, rol) => actualizarRol.run(rol, correo).changes === 1,
    cerrar: () => db.close(),
  };
}
