import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { crearApp } from '../src/app.js';
import { abrirUsuarios } from '../src/usuarios.js';
import { firmarToken, verificarToken } from '../src/seguridad.js';

const secreto = 'x'.repeat(48);
let servidor;
let url;

const pedir = async (ruta, { method = 'GET', body, token } = {}) => {
  const respuesta = await fetch(`${url}${ruta}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { estado: respuesta.status, datos: await respuesta.json() };
};

before(async () => {
  servidor = createServer(crearApp({ usuarios: abrirUsuarios(':memory:'), secreto }));
  await new Promise((listo) => servidor.listen(0, listo));
  url = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());

describe('tokens', () => {
  it('acepta un token propio y rechaza uno alterado o vencido', () => {
    const token = firmarToken({ sub: '1' }, secreto);
    assert.equal(verificarToken(token, secreto).sub, '1');
    assert.equal(verificarToken(`${token}x`, secreto), null);
    assert.equal(verificarToken(token, 'y'.repeat(48)), null);
    assert.equal(verificarToken(firmarToken({ sub: '1' }, secreto, -1), secreto), null);
  });
});

describe('registro e inicio de sesión', () => {
  const cuenta = { nombre: 'Ana Pérez', correo: 'Ana@Correo.com', contrasena: 'clave-segura-1' };

  it('registra una cuenta y devuelve token sin la contraseña', async () => {
    const { estado, datos } = await pedir('/api/auth/registro', { method: 'POST', body: cuenta });
    assert.equal(estado, 201);
    assert.ok(datos.token);
    assert.deepEqual(Object.keys(datos.usuario).sort(), ['correo', 'id', 'nombre', 'rol']);
    assert.equal(datos.usuario.correo, 'ana@correo.com');
  });

  it('no permite registrar el mismo correo dos veces', async () => {
    const { estado } = await pedir('/api/auth/registro', { method: 'POST', body: cuenta });
    assert.equal(estado, 409);
  });

  it('valida los datos del registro', async () => {
    const { estado } = await pedir('/api/auth/registro', { method: 'POST', body: { ...cuenta, correo: 'otro@correo.com', contrasena: 'corta' } });
    assert.equal(estado, 400);
  });

  it('inicia sesión y consulta el perfil con el token', async () => {
    const login = await pedir('/api/auth/login', { method: 'POST', body: { correo: 'ana@correo.com', contrasena: cuenta.contrasena } });
    assert.equal(login.estado, 200);
    const perfil = await pedir('/api/auth/perfil', { token: login.datos.token });
    assert.equal(perfil.estado, 200);
    assert.equal(perfil.datos.nombre, 'Ana Pérez');
  });

  it('rechaza una contraseña incorrecta y un perfil sin token', async () => {
    assert.equal((await pedir('/api/auth/login', { method: 'POST', body: { correo: 'ana@correo.com', contrasena: 'otra-clave-1' } })).estado, 401);
    assert.equal((await pedir('/api/auth/perfil')).estado, 401);
  });
});

describe('roles', () => {
  it('cambia el rol de una cuenta existente y no de una que no existe', () => {
    const usuarios = abrirUsuarios(':memory:');
    usuarios.crear('Op', 'op@correo.com', 'hash');
    assert.equal(usuarios.cambiarRol('op@correo.com', 'OPERADOR'), true);
    assert.equal(usuarios.buscarPorCorreo('op@correo.com').rol, 'OPERADOR');
    assert.equal(usuarios.cambiarRol('nadie@correo.com', 'OPERADOR'), false);
    usuarios.cerrar();
  });
});
