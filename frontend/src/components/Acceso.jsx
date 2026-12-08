import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import Icon from './Icon.jsx';

const sinAnimaciones = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const VACIO = { nombre: '', correo: '', contrasena: '', confirmar: '' };

const TEXTOS = {
  login: {
    titulo: 'Inicia sesión',
    subtitulo: 'Entra con tu cuenta para ver alertas, puntos seguros y enviar reportes.',
    boton: 'Iniciar sesión',
    enviando: 'Validando acceso…',
    icono: 'login',
  },
  registro: {
    titulo: 'Crea tu cuenta',
    subtitulo: 'Regístrate para recibir alertas de tu zona y reportar lo que pasa a tu alrededor.',
    boton: 'Crear cuenta',
    enviando: 'Creando tu cuenta…',
    icono: 'registro',
  },
};

// Revisa el formulario antes de enviarlo; el servicio vuelve a validar todo
function revisar(modo, datos) {
  if (modo === 'registro' && datos.nombre.trim().length < 2) return 'Escribe tu nombre';
  if (!datos.correo.trim() || !datos.contrasena) return 'Escribe tu correo y tu contraseña';
  if (modo === 'registro' && datos.contrasena.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (modo === 'registro' && datos.contrasena !== datos.confirmar) return 'Las contraseñas no coinciden';
  return '';
}

// Panel de acceso que se despliega debajo del botón de la cabecera.
// Usa <dialog>: bloquea el resto de la página, maneja el foco y se cierra con Escape
export default function Acceso({ modoInicial = 'login', aviso, alEntrar, alCerrar, anclaRef }) {
  const dialogo = useRef(null);
  const primerCampo = useRef(null);
  const [modo, setModo] = useState(modoInicial);
  const [datos, setDatos] = useState(VACIO);
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const textos = TEXTOS[modo];

  useEffect(() => {
    const panel = dialogo.current;
    // Coloca el panel justo debajo del botón que lo abrió
    const ubicar = () => {
      const boton = anclaRef?.current?.getBoundingClientRect();
      if (!boton) return;
      panel.style.setProperty('--ancla-arriba', `${boton.bottom + 12}px`);
      panel.style.setProperty('--ancla-derecha', `${document.documentElement.clientWidth - boton.right}px`);
    };
    ubicar();
    panel.showModal();
    window.addEventListener('resize', ubicar);
    return () => {
      window.removeEventListener('resize', ubicar);
      panel.close();
    };
  }, [anclaRef]);

  useEffect(() => primerCampo.current?.focus(), [modo]);

  const cerrar = () => (sinAnimaciones() ? alCerrar() : setCerrando(true));
  const cambiar = (e) => setDatos({ ...datos, [e.target.name]: e.target.value });
  const cambiarModo = (nuevo) => {
    setModo(nuevo);
    setError('');
    setDatos((actual) => ({ ...VACIO, correo: actual.correo }));
  };

  const enviar = async (e) => {
    e.preventDefault();
    const problema = revisar(modo, datos);
    if (problema) {
      setError(problema);
      return;
    }
    setEnviando(true);
    setError('');
    const cuerpo = modo === 'registro'
      ? { nombre: datos.nombre.trim(), correo: datos.correo.trim(), contrasena: datos.contrasena }
      : { correo: datos.correo.trim(), contrasena: datos.contrasena };
    try {
      alEntrar(await api(`/auth/${modo}`, { method: 'POST', body: cuerpo }));
    } catch (fallo) {
      setError(fallo.message);
      setEnviando(false);
    }
  };

  const mensaje = error || aviso;
  const tipoClave = verClave ? 'text' : 'password';

  return (
    <dialog
      ref={dialogo}
      className={`login-dialog ${cerrando ? 'cerrando' : ''}`}
      aria-labelledby="titulo-acceso"
      onCancel={(e) => { e.preventDefault(); cerrar(); }}
      onClick={(e) => e.target === e.currentTarget && cerrar()}
      onAnimationEnd={(e) => cerrando && e.target === e.currentTarget && alCerrar()}
    >
      <div className="login-contenido">
        <div className="login-cabecera">
          <span className="login-heading-icon"><Icon name="shield" size={21} /></span>
          <button type="button" className="icon-button" onClick={cerrar} title="Cerrar" aria-label="Cerrar">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="acceso-pestanas" role="tablist" aria-label="Tipo de acceso">
          {Object.entries({ login: 'Iniciar sesión', registro: 'Crear cuenta' }).map(([valor, etiqueta]) => (
            <button key={valor} type="button" role="tab" aria-selected={modo === valor}
              className={modo === valor ? 'activa' : ''} onClick={() => cambiarModo(valor)}>
              {etiqueta}
            </button>
          ))}
        </div>

        <h2 id="titulo-acceso">{textos.titulo}</h2>
        <p className="login-subtitle">{textos.subtitulo}</p>

        <form key={modo} className="login-form" onSubmit={enviar} noValidate>
          {modo === 'registro' && (
            <label className="field">
              <span>Nombre completo</span>
              <input ref={primerCampo} name="nombre" autoComplete="name" maxLength={80} placeholder="Tu nombre y apellido"
                value={datos.nombre} onChange={cambiar} />
            </label>
          )}
          <label className="field">
            <span>Correo electrónico</span>
            <input ref={modo === 'login' ? primerCampo : undefined} name="correo" type="email" autoComplete="username"
              maxLength={120} placeholder="nombre@correo.com" value={datos.correo} onChange={cambiar} />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <span className="campo-clave">
              <input name="contrasena" type={tipoClave} maxLength={72}
                autoComplete={modo === 'login' ? 'current-password' : 'new-password'}
                placeholder={modo === 'login' ? 'Ingresa tu contraseña' : 'Mínimo 8 caracteres'}
                value={datos.contrasena} onChange={cambiar} />
              <button type="button" className="icon-button" onClick={() => setVerClave(!verClave)}
                aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'} title={verClave ? 'Ocultar' : 'Mostrar'}>
                <Icon name={verClave ? 'eye-off' : 'eye'} size={17} />
              </button>
            </span>
          </label>
          {modo === 'registro' && (
            <label className="field">
              <span>Confirma la contraseña</span>
              <input name="confirmar" type={tipoClave} autoComplete="new-password" maxLength={72}
                placeholder="Repite la contraseña" value={datos.confirmar} onChange={cambiar} />
            </label>
          )}
          {mensaje && <div className="login-error" role="alert"><Icon name="alerta" size={17} />{mensaje}</div>}
          <button className="button button-primary login-submit" type="submit" disabled={enviando}>
            <span>{enviando ? textos.enviando : textos.boton}</span>
            <Icon name={textos.icono} size={18} />
          </button>
        </form>
        <div className="login-security"><Icon name="shield" size={15} /> Contraseña cifrada · Sesión con JWT de 30 minutos</div>
      </div>
    </dialog>
  );
}
