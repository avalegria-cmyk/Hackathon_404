import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { crearApp } from './app.js';
import { abrirUsuarios } from './usuarios.js';

const puerto = Number(process.env.PORT ?? 4000);
const rutaBase = process.env.DB_PATH ?? './datos/usuarios.db';
const secreto = process.env.JWT_SECRET;

if (!secreto) {
  console.error('Falta JWT_SECRET. Copia .env.example a .env y genera un secreto (ver README).');
  process.exit(1);
}

mkdirSync(dirname(rutaBase), { recursive: true });
const usuarios = abrirUsuarios(rutaBase);
const servidor = createServer(crearApp({ usuarios, secreto }));

servidor.listen(puerto, () => console.log(`Servicio de autenticación en http://localhost:${puerto}`));

const apagar = () => servidor.close(() => { usuarios.cerrar(); process.exit(0); });
process.on('SIGTERM', apagar);
process.on('SIGINT', apagar);
