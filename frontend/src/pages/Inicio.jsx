import { useCallback, useRef, useState } from 'react';
import Acceso from '../components/Acceso.jsx';
import BotonTema from '../components/BotonTema.jsx';
import useSosAbierto from '../hooks/useSosAbierto.js';
import { hayBorradorReciente } from '../modulos/reportes/borrador.js';
import { esApp, urlServidor } from '../servidor.js';
import useBarraVisible from '../hooks/useBarraVisible.js';
import Icon from '../components/Icon.jsx';
import Marca from '../components/Marca.jsx';
import { MODULOS } from '../modulos.js';
import Alertas from '../modulos/alertas/Alertas.jsx';
import PuntosSeguros from '../modulos/puntos-seguros/PuntosSeguros.jsx';
import Reportes from '../modulos/reportes/Reportes.jsx';
import TramitesModulo from '../modulos/tramites/TramitesModulo.jsx';

const ANIO = new Date().getFullYear();
// Módulos que se abren sin cuenta y el texto de su botón
const PUBLICOS = {
  alertas: 'Ver el mapa de alertas →',
  tramites: 'Ver trámites y capacitación →',
  'puntos-seguros': 'Ver puntos seguros →',
  reportes: 'Reportar sin cuenta →',
};
// Pantalla de cada módulo público
const PANTALLAS = { alertas: Alertas, tramites: TramitesModulo, 'puntos-seguros': PuntosSeguros, reportes: Reportes };

// Página pública: presenta el sistema; para entrar se inicia sesión o se crea una cuenta
export default function Inicio({ alEntrar, aviso }) {
  // Si la sesión venció, el panel aparece abierto con el aviso
  const [acceso, setAcceso] = useState(aviso ? 'login' : null);
  const botonCuenta = useRef(null);
  const barraVisible = useBarraVisible();
  // Los módulos se abren sin cuenta aquí mismo; las partes de operador o administrador piden iniciar sesión
  const [abierto, setAbierto] = useState(() => (hayBorradorReciente() ? 'reportes' : null));
  const [desdeAlerta, setDesdeAlerta] = useState(null); // ubicación con la que el módulo 1 abre el 3
  const Pantalla = PANTALLAS[abierto];
  const abrir = (id) => { setAbierto(id); window.scrollTo(0, 0); };
  const abrirReporte = () => abrir('reportes');
  // Al tocar la notificación de un SOS cercano se abre Reportes con ese pedido de ayuda
  const [sosAbierto, cerrarSos] = useSosAbierto(useCallback(() => { setAbierto('reportes'); window.scrollTo(0, 0); }, []));

  return (
    <div className="tienda">
      <header className={`tienda-header ${barraVisible || acceso ? '' : 'tienda-header-oculta'}`}>
        <div className="tienda-barra">
          <Marca />
          <nav className="inicio-enlaces" aria-label="Secciones de la página">
            <a href="#modulos">Módulos</a>
            <a href="#como-funciona">Cómo funciona</a>
          </nav>
          <BotonTema />
          <button type="button" className="button button-secondary inicio-registro" onClick={() => setAcceso('registro')}>
            Crear cuenta
          </button>
          <button ref={botonCuenta} type="button" className={`tienda-cuenta ${acceso ? 'activo' : ''}`}
            onClick={() => setAcceso('login')} aria-haspopup="dialog" aria-expanded={Boolean(acceso)}>
            <Icon name="user" size={22} strokeWidth={1.6} />
            <span><small>Hola, identifícate</small><strong>Iniciar sesión</strong></span>
          </button>
        </div>
      </header>

      {Pantalla ? (
        <main className="tienda-main reporte-publico">
          <button type="button" className="enlace reporte-volver" onClick={() => setAbierto(null)}>← Volver al inicio</button>
          {abierto === 'reportes' && (
            <p className="reporte-sin-cuenta" role="note">
              Estás reportando <strong>sin cuenta</strong>: tu reporte llega a un operador para que lo revise.
              Si creas una cuenta, podrás seguirlo desde cualquier celular.
            </p>
          )}
          <Pantalla modulo={MODULOS.find((m) => m.id === abierto)}
            {...(abierto === 'alertas' && { alIrPuntoSeguro: (pos) => { setDesdeAlerta(pos); abrir('puntos-seguros'); } })}
            {...(abierto === 'puntos-seguros' && { desde: desdeAlerta })}
            {...(abierto === 'reportes' && { sosAbierto, alCerrarSos: cerrarSos })} />
        </main>
      ) : (
      <main className="tienda-main">
        <section className="tienda-hero">
          <span className="panel-kicker">ALERTA TEMPRANA · ECUADOR</span>
          <h1>Anticipa la crecida, <em>protege a tu comunidad.</em></h1>
          <p>
            Cuando llueve fuerte río arriba, el agua llega horas después a los pueblos de aguas abajo.
            Cruzamos datos del INAMHI, sensores y reportes ciudadanos para avisarte antes y guiarte a un lugar seguro.
          </p>
          <div className="tienda-hero-datos">
            <span><Icon name="alerta-rio" size={16} /> Datos hidrometeorológicos públicos</span>
            <span><Icon name="shield" size={16} /> Cuenta protegida con JWT</span>
          </div>
          <div className="inicio-acciones">
            <button type="button" className="button boton-reportar" onClick={abrirReporte}>
              <Icon name="reporte" size={17} /> Reportar una emergencia
            </button>
            <button type="button" className="button button-primary" onClick={() => setAcceso('registro')}>
              <Icon name="registro" size={17} /> Crear cuenta gratis
            </button>
            <button type="button" className="button button-secondary" onClick={() => setAcceso('login')}>
              Ya tengo cuenta
            </button>
          </div>
        </section>

        <section id="modulos" className="tienda-catalogo" aria-labelledby="titulo-modulos">
          <div className="tienda-catalogo-heading">
            <h2 id="titulo-modulos">Cuatro módulos, un mismo objetivo</h2>
          </div>
          <ul className="modulos-grid">
            {MODULOS.map((m) => (PUBLICOS[m.id] ? (
              <li key={m.id}>
                <button type="button" className="surface modulo-tarjeta modulo-boton" onClick={() => { setDesdeAlerta(null); abrir(m.id); }}>
                  <span className="modulo-icono"><Icon name={m.icono} size={22} /></span>
                  <h3>{m.nombre}</h3>
                  <p>{m.resumen}</p>
                  <span className="estado-pill estado-abierto">{PUBLICOS[m.id]}</span>
                </button>
              </li>
            ) : (
              <li key={m.id} className="surface modulo-tarjeta">
                <span className="modulo-icono"><Icon name={m.icono} size={22} /></span>
                <h3>{m.nombre}</h3>
                <p>{m.resumen}</p>
              </li>
            )))}
          </ul>
        </section>

        <section id="como-funciona" className="como-funciona surface" aria-labelledby="titulo-como">
          <h2 id="titulo-como">Cómo funciona</h2>
          <ol>
            <li><strong>Detectamos</strong><span>Sensores, datos del INAMHI y reportes muestran dónde está lloviendo y cómo sube el río.</span></li>
            <li><strong>Avisamos</strong><span>Si tu zona está aguas abajo, recibes la alerta antes de que llegue la crecida.</span></li>
            <li><strong>Te guiamos</strong><span>Ves el punto seguro más cercano, la ruta para llegar y los trámites para después.</span></li>
          </ol>
        </section>
      </main>
      )}

      <footer className="tienda-footer">
        © {ANIO} Alerta Temprana · Hackathon 404
        {esApp() && (
          <button type="button" className="enlace cambiar-servidor"
            onClick={() => { localStorage.removeItem('servidor'); window.location.reload(); }}>
            Servidor: {urlServidor().replace(/^https?:\/\//, '')} · Cambiar
          </button>
        )}
      </footer>

      {acceso && (
        <Acceso modoInicial={acceso} aviso={aviso} alEntrar={alEntrar} anclaRef={botonCuenta}
          alCerrar={() => setAcceso(null)} />
      )}
    </div>
  );
}
