// Asigna un rol a una cuenta que ya existe. Se corre en el servidor, nunca desde la web:
//   npm run rol -- correo@ejemplo.com OPERADOR                                   (desarrollo)
//   docker compose exec servicio-auth node src/rol.js correo@ejemplo.com OPERADOR  (Docker)
// La persona debe cerrar sesión y volver a entrar para que su token traiga el rol nuevo.
import { ROLES, abrirUsuarios } from './usuarios.js';

const [correo, rol] = process.argv.slice(2);
const rolNormal = String(rol ?? '').toUpperCase();

if (!correo || !ROLES.includes(rolNormal)) {
  console.error(`Uso: node src/rol.js <correo> <${ROLES.join('|')}>`);
  process.exit(1);
}

const usuarios = abrirUsuarios(process.env.DB_PATH ?? './datos/usuarios.db');
const cambiado = usuarios.cambiarRol(correo.trim().toLowerCase(), rolNormal);
usuarios.cerrar();

if (!cambiado) {
  console.error('No existe una cuenta con ese correo. Primero regístrate en la app.');
  process.exit(1);
}
console.log(`Listo: ${correo} ahora es ${rolNormal}. Debe cerrar sesión y volver a entrar.`);
