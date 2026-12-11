import { useCallback, useEffect, useState } from 'react';
import { api, borrarSesion, guardarSesion, leerSesion } from './api.js';
import BotonTema from './components/BotonTema.jsx';
import ConfigServidor from './components/ConfigServidor.jsx';
import { servidorConfigurado } from './servidor.js';
import useBarraVisible from './hooks/useBarraVisible.js';
import useSosAbierto from './hooks/useSosAbierto.js';
import { hayBorradorReciente } from './modulos/reportes/borrador.js';
import Icon from './components/Icon.jsx';
import Marca from './components/Marca.jsx';
import PantallaCarga from './components/PantallaCarga.jsx';
import { MODULOS } from './modulos.js';
import Alertas from './modulos/alertas/Alertas.jsx';
import PuntosSeguros from './modulos/puntos-seguros/PuntosSeguros.jsx';
import Reportes from './modulos/reportes/Reportes.jsx';
import Inicio from './pages/Inicio.jsx';
import Modulo from './pages/Modulo.jsx';
import Resumen from './pages/Resumen.jsx';
import TramitesModulo from './modulos/tramites/TramitesModulo.jsx';

const ESPERA_CARGA = 1400; // la pantalla de carga se ve al menos este tiempo (ms)
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

// Menú lateral: inicio y un enlace por módulo
const SECCIONES = [
  { id: 'inicio', nombre: 'Inicio', icono: 'inicio' },
  ...MODULOS.map((m) => ({ id: m.id, nombre: m.nombre, icono: m.icono, modulo: m })),
];

export default function App() {
  const [sesion, setSesion] = useState(leerSesion);
  const servidorListo = servidorConfigurado(); // en la APK, hasta que se elige el servidor
  const [cargando, setCargando] = useState(() => Boolean(leerSesion()));
  // Si había un reporte a medias (Android cerró la app con la cámara abierta), se vuelve a él
  const [seccion, setSeccion] = useState(() => (hayBorradorReciente() ? 'reportes' : 'inicio'));
  const [desdeAlerta, setDesdeAlerta] = useState(null); // ubicación con la que el módulo 1 abre el 3
  const barraVisible = useBarraVisible();
  const [sosAbierto, cerrarSos] = useSosAbierto(useCallback(() => { setSeccion('reportes'); window.scrollTo(0, 0); }, []));

  // En el celular el menú de módulos se desliza: el módulo abierto queda a la vista
  useEffect(() => {
    const nav = document.querySelector('.side-nav');
    const activo = nav?.querySelector('.nav-item.active');
    if (!nav || !activo || nav.scrollWidth <= nav.clientWidth) return;
    const desplazar = activo.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollTo({ left: nav.scrollLeft + desplazar - (nav.clientWidth - activo.offsetWidth) / 2, behavior: 'smooth' });
  }, [seccion]);
  const [aviso, setAviso] = useState('');

  const salir = useCallback((mensaje = '') => {
    borrarSesion();
    setSesion(null);
    setCargando(false);
    setSeccion('inicio');
    setAviso(mensaje);
  }, []);

  // Si había una sesión guardada, se confirma con el servicio antes de mostrar el espacio
  useEffect(() => {
    if (!leerSesion()) return;
    Promise.all([api('/auth/perfil'), esperar(ESPERA_CARGA)])
      .then(([usuario]) => {
        const actual = { ...leerSesion(), usuario };
        guardarSesion(actual);
        setSesion(actual);
        setCargando(false);
      })
      .catch(() => salir('Tu sesión venció. Inicia sesión de nuevo.'));
  }, [salir]);

  useEffect(() => {
    const vencida = () => salir('Tu sesión venció. Inicia sesión de nuevo.');
    window.addEventListener('sesion-vencida', vencida);
    return () => window.removeEventListener('sesion-vencida', vencida);
  }, [salir]);

  const entrar = async (datos) => {
    guardarSesion(datos);
    setAviso('');
    setSeccion('inicio');
    setCargando(true);
    setSesion(datos);
    await esperar(ESPERA_CARGA);
    setCargando(false);
  };

  if (!servidorListo) return <ConfigServidor alListo={() => window.location.reload()} />;
  if (!sesion) return <Inicio alEntrar={entrar} aviso={aviso} />;
  const { nombre, rol } = sesion.usuario;
  if (cargando) return <PantallaCarga nombre={nombre} />;

  const actual = SECCIONES.find((s) => s.id === seccion) ?? SECCIONES[0];
  const inicial = nombre.slice(0, 1).toUpperCase();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Marca />

        <div className="sidebar-caption">ESPACIO DE TRABAJO</div>
        <nav className="side-nav" aria-label="Secciones">
          {SECCIONES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`nav-item ${s.id === actual.id ? 'active' : ''}`}
              aria-current={s.id === actual.id ? 'page' : undefined}
              onClick={() => { setDesdeAlerta(null); setSeccion(s.id); }}
            >
              <Icon name={s.icono} size={19} />
              <span>{s.nombre}</span>
              {s.modulo && <small className="nav-numero">{s.modulo.numero}</small>}
              {s.id === actual.id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-profile">
          <span className="avatar">{inicial}</span>
          <span className="profile-copy">
            <strong>{nombre}</strong>
            <small>{rol}</small>
          </span>
          <button type="button" className="icon-button logout-button" onClick={() => salir()} title="Cerrar sesión" aria-label="Cerrar sesión">
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className={`topbar ${barraVisible ? '' : 'topbar-oculta'}`}>
          <div className="breadcrumbs"><span>Espacio de trabajo</span><b>/</b><strong>{actual.nombre}</strong></div>
          <div className="topbar-user">
            <BotonTema />
            <span className="topbar-divider" />
            <span className="topbar-status"><span /> Sesión activa</span>
            <span className="topbar-divider" />
            <span className="avatar avatar-small">{inicial}</span>
            <span className="topbar-name">{nombre}</span>
            {/* En tableta y celular el perfil del menú lateral se oculta: aquí queda la salida */}
            <button type="button" className="icon-button topbar-salir" onClick={() => salir()} title="Cerrar sesión" aria-label="Cerrar sesión">
              <Icon name="logout" size={18} />
            </button>
          </div>
        </header>

        <div className="page-content" key={actual.id}>
          {!actual.modulo && <Resumen nombre={nombre} alAbrir={setSeccion} />}
          {actual.id === 'alertas' && <Alertas modulo={actual.modulo} alIrPuntoSeguro={(pos) => { setDesdeAlerta(pos); setSeccion('puntos-seguros'); window.scrollTo(0, 0); }} />}
          {actual.id === 'puntos-seguros' && <PuntosSeguros modulo={actual.modulo} desde={desdeAlerta} />}
          {actual.id === 'reportes' && <Reportes modulo={actual.modulo} sosAbierto={sosAbierto} alCerrarSos={cerrarSos} />}
          {actual.id === 'tramites' && <TramitesModulo modulo={actual.modulo} />}
          {actual.modulo && !['alertas', 'puntos-seguros', 'reportes', 'tramites'].includes(actual.id) && <Modulo modulo={actual.modulo} />}
        </div>
        <footer className="page-footer"><span>Alerta Temprana · Microservicios</span><span>Hackathon 404</span></footer>
      </main>
    </div>
  );
}
