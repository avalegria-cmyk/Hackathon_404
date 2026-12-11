import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, ChevronRight, CircleCheck, Clock, LoaderCircle, MapPin, Radio, Trash2, WifiOff } from 'lucide-react';
import { leerSesion } from '../../api.js';
import ConfirmarLimpieza from './ConfirmarLimpieza.jsx';
import { alCambiarMalla, estadoMalla, leerRecibidos, mallaSoportada, reiniciarMalla } from './malla.js';
import DetalleSos from './DetalleSos.jsx';
import { leerGps } from './ubicacion.js';
import { esApp } from '../../servidor.js';
import {
  activarAvisos, actualizarZonaAvisos, alCambiarSos, atenderSos, crearSos, desactivarAvisos, estadoAvisos, formatoDistancia,
  leerOcultos, leerSos, ocultarSos, sincronizarSos, sosCercanos,
} from './sos.js';

const MANTENER_MS = 2000; // se mantiene presionado para evitar un SOS por un toque sin querer
// En la APK no hay avisos push todavía: la lista es la forma de enterarse, por eso se revisa más seguido
const REVISAR_CERCANOS_MS = esApp() ? 20_000 : 60_000;
const PERSONAS = [1, 2, 3, 4, 5];

const haceCuanto = (iso) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  return min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h`;
};

// ¿Ya hay permiso de ubicación? Así no se pide el GPS al abrir la pantalla si la persona no lo dio antes
// En la APK el permiso lo pide Android al abrir y el WebView no lo informa por navigator.permissions
const ubicacionPermitida = async () => {
  if (esApp()) return true;
  try {
    return (await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'granted';
  } catch {
    return false;
  }
};

export default function PanelSos({ sosAbierto, alCerrarSos }) {
  const [personas, setPersonas] = useState(1);
  const [mensaje, setMensaje] = useState('');
  const [fase, setFase] = useState('listo'); // listo | presionando | ubicando | enviando
  const [error, setError] = useState('');
  const [enviados, setEnviados] = useState(leerSos);
  const [malla, setMalla] = useState(estadoMalla);
  const [porMalla, setPorMalla] = useState(leerRecibidos);
  const [abiertoMalla, setAbiertoMalla] = useState(null);
  const [ocultos, setOcultos] = useState(leerOcultos);
  const [limpiando, setLimpiando] = useState(null); // 'cercanos' | 'malla'
  const esOperador = ['OPERADOR', 'ADMIN'].includes(leerSesion()?.usuario?.rol);
  const [avisos, setAvisos] = useState('cargando');
  const [errorAvisos, setErrorAvisos] = useState('');
  const [cercanos, setCercanos] = useState([]);
  const [estadoCercanos, setEstadoCercanos] = useState('inactivo'); // inactivo | buscando | listo | sin-gps | sin-conexion
  const [abierto, setAbierto] = useState(sosAbierto ?? null);
  const temporizador = useRef(null);

  useEffect(() => { if (sosAbierto) setAbierto(sosAbierto); }, [sosAbierto]);

  useEffect(() => {
    const refrescar = () => setEnviados(leerSos());
    const quitar = alCambiarSos(refrescar);
    const quitarMalla = alCambiarMalla(() => { setMalla(estadoMalla()); setPorMalla(leerRecibidos()); });
    const conectado = () => sincronizarSos();
    window.addEventListener('online', conectado);
    sincronizarSos();
    estadoAvisos().then(setAvisos).catch(() => setAvisos('no_soportado'));
    return () => { quitar(); quitarMalla(); window.removeEventListener('online', conectado); };
  }, []);

  // SOS cercanos: se revisan cada minuto si ya hay permiso de ubicación
  const revisarCercanos = useCallback(async (pedirGps = false) => {
    if (!pedirGps && !(await ubicacionPermitida())) return;
    setEstadoCercanos((e) => (e === 'inactivo' ? 'buscando' : e));
    let yo;
    try {
      yo = await leerGps();
    } catch {
      setEstadoCercanos('sin-gps'); // se intenta en la próxima vuelta
      return;
    }
    try {
      const { sos } = await sosCercanos(yo);
      const propios = new Set(leerSos().map((s) => s.id));
      setCercanos(sos.filter((s) => !propios.has(s.id)));
      setEstadoCercanos('listo');
      actualizarZonaAvisos(yo);
    } catch {
      setEstadoCercanos('sin-conexion');
    }
  }, []);

  useEffect(() => {
    revisarCercanos();
    const intervalo = setInterval(revisarCercanos, REVISAR_CERCANOS_MS);
    return () => clearInterval(intervalo);
  }, [revisarCercanos]);

  const enviar = async () => {
    setFase('ubicando');
    setError('');
    let yo;
    try {
      yo = await leerGps();
    } catch {
      setFase('listo');
      setError('Sin tu ubicación no podemos decir dónde estás. Activa el GPS y vuelve a intentarlo, o llama al 911.');
      return;
    }
    setFase('enviando');
    await crearSos({ ...yo, personas, mensaje });
    setMensaje('');
    setFase('listo');
  };

  const empezar = (evento) => {
    if (fase !== 'listo' || (evento.type === 'keydown' && (evento.repeat || ![' ', 'Enter'].includes(evento.key)))) return;
    evento.preventDefault();
    setFase('presionando');
    temporizador.current = setTimeout(enviar, MANTENER_MS);
  };
  const soltar = () => {
    if (fase !== 'presionando') return;
    clearTimeout(temporizador.current);
    setFase('listo');
  };
  useEffect(() => () => clearTimeout(temporizador.current), []);

  const cambiarAvisos = async () => {
    setErrorAvisos('');
    if (avisos === 'activo') {
      await desactivarAvisos();
      setAvisos('inactivo');
      return;
    }
    setAvisos('cargando');
    try {
      await activarAvisos(await leerGps());
      setAvisos('activo');
      revisarCercanos(true);
    } catch (e) {
      setErrorAvisos(e.message);
      setAvisos(await estadoAvisos().catch(() => 'inactivo'));
    }
  };

  const cerrarDetalle = () => { setAbierto(null); alCerrarSos?.(); };
  const cercanosVisibles = cercanos.filter((s) => !ocultos.has(s.id));
  const mallaVisibles = porMalla.filter((s) => !ocultos.has(s.id));
  const aLimpiar = limpiando === 'malla' ? mallaVisibles : cercanosVisibles;
  const limpiar = () => {
    ocultarSos(aLimpiar.map((s) => s.id));
    setOcultos(leerOcultos());
  };
  const atenderTodos = async () => {
    await Promise.all(aLimpiar.map((s) => atenderSos(s.id)));
    limpiar();
    revisarCercanos();
  };
  const ultimo = enviados[0];
  const reciente = ultimo && Date.now() - new Date(ultimo.creado_en) < 6 * 3600 * 1000 ? ultimo : null;
  const ocupado = fase === 'ubicando' || fase === 'enviando';

  return (
    <div className="sos-zona">
      {abierto && <DetalleSos id={abierto} alCerrar={cerrarDetalle} />}
      {abiertoMalla && porMalla.some((s) => s.id === abiertoMalla) && (
        <DetalleSos local={porMalla.find((s) => s.id === abiertoMalla)} alCerrar={() => setAbiertoMalla(null)} />
      )}

      {limpiando && aLimpiar.length > 0 && (
        <ConfirmarLimpieza cantidad={aLimpiar.length} esOperador={esOperador && limpiando === 'cercanos'}
          alLimpiar={limpiar} alAtenderTodos={atenderTodos} alCerrar={() => setLimpiando(null)} />
      )}

      {mallaVisibles.length > 0 && (
        <section className="surface sos-cercanos" aria-labelledby="sos-malla-titulo">
          <div className="sos-cercanos-cabecera">
            <h2 id="sos-malla-titulo"><Radio size={16} aria-hidden="true" /> Llegaron por la red mesh</h2>
            <button type="button" className="sos-limpiar" onClick={() => setLimpiando('malla')}>
              <Trash2 size={14} aria-hidden="true" /> Limpiar
            </button>
          </div>
          <ul>
            {mallaVisibles.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => { setAbiertoMalla(s.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                  <span className="sos-punto" aria-hidden="true" />
                  <span>
                    <strong>{s.personas === 1 ? '1 persona' : `${s.personas} personas`} · {s.saltos} {s.saltos === 1 ? 'salto' : 'saltos'}</strong>
                    <small>{haceCuanto(s.recibido_en)}{s.dispositivo ? ` · desde un ${s.dispositivo}` : ''}{s.ubicacion.precision_m ? ` · GPS ±${s.ubicacion.precision_m} m` : ''} · {s.entregado ? 'ya llegó al operador' : 'buscando un celular con internet'}{s.mensaje ? ` · “${s.mensaje}”` : ''}</small>
                  </span>
                  <MapPin size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cercanosVisibles.length === 0 && estadoCercanos !== 'inactivo' && (
        <p className="sos-cercanos-estado" role="status">
          {estadoCercanos === 'buscando' && 'Buscando pedidos de ayuda cerca de ti…'}
          {estadoCercanos === 'listo' && (cercanos.length > 0
            ? 'Limpiaste la lista: no hay pedidos de ayuda nuevos cerca de ti.'
            : 'No hay pedidos de ayuda a menos de 2 km.')}
          {estadoCercanos === 'sin-gps' && 'No se pudo leer tu ubicación: activa el GPS para ver pedidos de ayuda cercanos.'}
          {estadoCercanos === 'sin-conexion' && 'Sin conexión con el servidor: no se pueden ver pedidos de ayuda cercanos.'}
          <button type="button" className="texto-boton" onClick={() => revisarCercanos(true)}>Actualizar</button>
        </p>
      )}

      {cercanosVisibles.length > 0 && (
        <section className="surface sos-cercanos" aria-labelledby="sos-cercanos-titulo">
          <div className="sos-cercanos-cabecera">
            <h2 id="sos-cercanos-titulo">Piden ayuda cerca de ti{cercanosVisibles.length > 3 ? ` · ${cercanosVisibles.length}` : ''}</h2>
            <button type="button" className="sos-limpiar" onClick={() => setLimpiando('cercanos')}>
              <Trash2 size={14} aria-hidden="true" /> Limpiar
            </button>
          </div>
          <ul>
            {cercanosVisibles.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setAbierto(s.id)}>
                  <span className="sos-punto" aria-hidden="true" />
                  <span>
                    <strong>{s.personas === 1 ? '1 persona' : `${s.personas} personas`} · a {formatoDistancia(s.distancia_m)}</strong>
                    <small>{haceCuanto(s.recibido_en)}{s.mensaje ? ` · “${s.mensaje}”` : ''}</small>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="surface sos-tarjeta" aria-labelledby="sos-titulo">
        <div className="sos-texto">
          <h2 id="sos-titulo">¿Necesitas ayuda ahora?</h2>
          <p>Mantén presionado el botón 2 segundos. Enviamos tu ubicación al operador y avisamos a quienes tienen la app a menos de 2 km.</p>

          <fieldset className="sos-personas">
            <legend>¿Cuántas personas necesitan ayuda?</legend>
            <div>
              {PERSONAS.map((n) => (
                <button key={n} type="button" aria-pressed={personas === n} className={personas === n ? 'activa' : ''}
                  onClick={() => setPersonas(n)} disabled={ocupado}>{n === 5 ? '5+' : n}</button>
              ))}
            </div>
          </fieldset>
          <label className="sos-mensaje-campo">
            <span>Mensaje corto <small>(opcional)</small></span>
            <input type="text" maxLength={140} value={mensaje} onChange={(e) => setMensaje(e.target.value)}
              placeholder="Ej.: estamos en el techo, hay un niño" disabled={ocupado} />
          </label>
        </div>

        <button type="button" className={`sos-boton ${fase}`} disabled={ocupado}
          onPointerDown={empezar} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
          onKeyDown={empezar} onKeyUp={soltar} onContextMenu={(e) => e.preventDefault()}
          aria-describedby="sos-ayuda">
          <span className="sos-anillo" aria-hidden="true" />
          {ocupado ? <LoaderCircle className="girando" size={30} aria-hidden="true" /> : <strong>SOS</strong>}
          <small>{fase === 'presionando' ? 'Sigue presionando…' : fase === 'ubicando' ? 'Buscando tu ubicación…'
            : fase === 'enviando' ? 'Enviando…' : 'Mantén presionado'}</small>
        </button>
        <span id="sos-ayuda" className="visualmente-oculto">Mantén presionado dos segundos para pedir ayuda</span>
      </section>

      {error && <p className="sos-alerta" role="alert">{error}</p>}

      {reciente && (
        <section className={`surface sos-estado ${reciente.envio.estado}`} aria-live="polite">
          {reciente.envio.estado === 'enviado' && <CircleCheck size={22} aria-hidden="true" />}
          {reciente.envio.estado === 'pendiente' && <WifiOff size={22} aria-hidden="true" />}
          {reciente.envio.estado === 'error' && <Clock size={22} aria-hidden="true" />}
          <div>
            <strong>{reciente.envio.estado === 'enviado' ? (reciente.envio.porMalla ? 'Tu SOS llegó por la red mesh' : 'Pedido de ayuda enviado')
              : reciente.envio.estado === 'pendiente' ? 'Sin señal: tu SOS está guardado' : 'No se pudo enviar el SOS'}</strong>
            <p>{reciente.envio.estado === 'enviado'
              ? 'El operador ya lo ve y avisamos a quienes están cerca. Quédate en un lugar seguro y alto; si puedes, llama al 911.'
              : reciente.envio.estado === 'pendiente'
                ? `Se enviará solo apenas haya conexión${malla.vecinos > 0 ? ` y ya lo pasamos por la red mesh a ${malla.vecinos} ${malla.vecinos === 1 ? 'celular cercano' : 'celulares cercanos'}` : ''}. Mientras tanto, busca un lugar alto y, si puedes, llama al 911.`
                : `${reciente.envio.mensaje}. Llama al 911.`}</p>
            <small><MapPin size={12} aria-hidden="true" /> {haceCuanto(reciente.creado_en)} · {reciente.personas} {reciente.personas === 1 ? 'persona' : 'personas'}</small>
          </div>
        </section>
      )}

      {mallaSoportada() && (
        <div className={`sos-malla ${malla.vecinos > 0 ? 'conectada' : malla.activa ? 'activa' : ''}`} role="status">
          <Radio size={16} aria-hidden="true" />
          <span>
            {malla.vecinos > 0 && (
              <strong>Conectado a {malla.vecinos === 1 ? 'un dispositivo' : `${malla.vecinos} dispositivos`}: {malla.dispositivos.join(', ')}</strong>
            )}
            {malla.vecinos === 0 && malla.activa && (malla.conectando > 0
              ? 'Red mesh activa · conectando con un celular cercano…'
              : 'Red mesh activa · buscando celulares con la app abierta cerca')}
            {!malla.activa && !malla.error && 'Encendiendo la red mesh…'}
            {!malla.activa && malla.error && 'Red mesh apagada: activa el Bluetooth y la ubicación para pasar el SOS sin internet.'}
            {!malla.activa && malla.error && <small>{malla.error}</small>}
          </span>
          {malla.vecinos === 0 && (
            <button type="button" className="texto-boton" onClick={() => reiniciarMalla()}>Buscar de nuevo</button>
          )}
        </div>
      )}

      {avisos !== 'no_soportado' && (
        <div className="sos-avisos">
          <span>
            {avisos === 'activo' ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
            {avisos === 'activo' ? 'Recibes avisos si alguien pide ayuda a menos de 2 km.'
              : avisos === 'bloqueado' ? 'Bloqueaste las notificaciones. Actívalas en los ajustes del navegador para recibir avisos.'
                : 'Recibe un aviso si alguien pide ayuda cerca de ti.'}
          </span>
          {avisos !== 'bloqueado' && (
            <button type="button" className="button button-secondary" onClick={cambiarAvisos} disabled={avisos === 'cargando'}>
              {avisos === 'activo' ? 'Desactivar' : avisos === 'cargando' ? 'Activando…' : 'Activar avisos'}
            </button>
          )}
          {errorAvisos && <p className="sos-nota" role="alert">{errorAvisos}</p>}
        </div>
      )}
    </div>
  );
}
