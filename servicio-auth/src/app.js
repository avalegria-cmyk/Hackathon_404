import { cifrarContrasena, compararContrasena, firmarToken, verificarToken } from './seguridad.js';

const LIMITE_CUERPO = 10 * 1024; // 10 KB
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_INTENTOS = 10; // intentos fallidos de inicio de sesión por IP
const VENTANA_MS = 15 * 60 * 1000; // en 15 minutos

class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

function responder(res, estado, datos) {
  res.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });
  res.end(JSON.stringify(datos));
}

async function leerJson(req) {
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new ErrorHttp(415, 'El cuerpo debe ser JSON');
  }
  let tamano = 0;
  const partes = [];
  for await (const parte of req) {
    tamano += parte.length;
    if (tamano > LIMITE_CUERPO) throw new ErrorHttp(413, 'La solicitud es demasiado grande');
    partes.push(parte);
  }
  try {
    const datos = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw new Error();
    return datos;
  } catch {
    throw new ErrorHttp(400, 'El cuerpo no es un JSON válido');
  }
}

const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '');

function validarRegistro({ nombre, correo, contrasena }) {
  const datos = { nombre: texto(nombre), correo: texto(correo).toLowerCase(), contrasena };
  if (datos.nombre.length < 2 || datos.nombre.length > 80) throw new ErrorHttp(400, 'Escribe tu nombre (de 2 a 80 caracteres)');
  if (!CORREO.test(datos.correo) || datos.correo.length > 120) throw new ErrorHttp(400, 'Escribe un correo electrónico válido');
  if (typeof contrasena !== 'string' || contrasena.length < 8 || contrasena.length > 72) {
    throw new ErrorHttp(400, 'La contraseña debe tener entre 8 y 72 caracteres');
  }
  return datos;
}

const publico = ({ id, nombre, correo, rol }) => ({ id, nombre, correo, rol });

export function crearApp({ usuarios, secreto }) {
  if (!secreto || secreto.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres');

  const intentos = new Map();
  // Un hash real para comparar cuando el correo no existe: así la respuesta tarda lo mismo
  const hashFalso = cifrarContrasena('contrasena-que-no-coincide');

  const sesion = (usuario) => ({
    token: firmarToken({ sub: String(usuario.id), nombre: usuario.nombre, rol: usuario.rol }, secreto),
    usuario: publico(usuario),
  });

  const bloqueado = (ip) => {
    const registro = intentos.get(ip);
    if (!registro) return false;
    if (Date.now() - registro.desde > VENTANA_MS) {
      intentos.delete(ip);
      return false;
    }
    return registro.cantidad >= MAX_INTENTOS;
  };
  const sumarIntento = (ip) => {
    const registro = intentos.get(ip) ?? { cantidad: 0, desde: Date.now() };
    registro.cantidad += 1;
    intentos.set(ip, registro);
  };

  const rutas = {
    'GET /api/auth/salud': () => [200, { estado: 'ok', servicio: 'auth' }],

    'POST /api/auth/registro': async (req) => {
      const datos = validarRegistro(await leerJson(req));
      if (usuarios.buscarPorCorreo(datos.correo)) throw new ErrorHttp(409, 'Ese correo ya tiene una cuenta');
      const id = usuarios.crear(datos.nombre, datos.correo, await cifrarContrasena(datos.contrasena));
      return [201, sesion(usuarios.buscarPorId(id))];
    },

    'POST /api/auth/login': async (req) => {
      const ip = req.socket.remoteAddress ?? 'desconocida';
      if (bloqueado(ip)) throw new ErrorHttp(429, 'Demasiados intentos. Espera unos minutos y vuelve a intentar');
      const cuerpo = await leerJson(req);
      const correo = texto(cuerpo.correo).toLowerCase();
      const contrasena = typeof cuerpo.contrasena === 'string' ? cuerpo.contrasena : '';
      if (!correo || !contrasena) throw new ErrorHttp(400, 'Escribe tu correo y tu contraseña');
      const usuario = usuarios.buscarPorCorreo(correo);
      const valida = await compararContrasena(contrasena, usuario?.contrasena ?? (await hashFalso));
      if (!usuario || !valida) {
        sumarIntento(ip);
        throw new ErrorHttp(401, 'Correo o contraseña incorrectos');
      }
      intentos.delete(ip);
      return [200, sesion(usuario)];
    },

    'GET /api/auth/perfil': (req) => {
      const [tipo, token] = String(req.headers.authorization ?? '').split(' ');
      const datos = tipo === 'Bearer' ? verificarToken(token, secreto) : null;
      const usuario = datos && usuarios.buscarPorId(Number(datos.sub));
      if (!usuario) throw new ErrorHttp(401, 'Tu sesión no es válida o ya venció');
      return [200, publico(usuario)];
    },
  };

  return async (req, res) => {
    const ruta = `${req.method} ${new URL(req.url, 'http://localhost').pathname}`;
    try {
      const manejar = rutas[ruta];
      if (!manejar) throw new ErrorHttp(404, 'Ruta no encontrada');
      const [estado, datos] = await manejar(req);
      responder(res, estado, datos);
    } catch (error) {
      if (error instanceof ErrorHttp) return responder(res, error.estado, { mensaje: error.message });
      console.error(error);
      responder(res, 500, { mensaje: 'Error interno del servicio' });
    }
  };
}
