import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  CircleCheck,
  Clock,
  LocateFixed,
  MapPin,
  PhoneCall,
  Send,
  Trash2,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import { AFECTACIONES, CATEGORIAS, GRAVEDADES, buscarCategoria } from './catalogo.js';
import { Camera as CamaraNativa, CameraResultType, CameraSource } from '@capacitor/camera';
import { App as AppNativa } from '@capacitor/app';
import { comprimirFoto, crearReporte } from './cola.js';
import { borrarBorrador, guardarBorrador, leerBorrador } from './borrador.js';
import { esApp } from '../../servidor.js';
import { PROVINCIAS, buscarParroquia, cantonesDe, leerGps, parroquiaCercana, parroquiasDe } from './ubicacion.js';

const PASOS = ['¿Qué pasa?', '¿Dónde y qué tan grave?', 'Foto y enviar'];
const LARGO_NOTA = 140;

// Reporte ciudadano en 3 pasos, casi todo con toques. Paso 4 = resultado
export default function FormularioReporte({ alVerMisReportes }) {
  const [inicial] = useState(() => leerBorrador() ?? {});
  const [paso, setPaso] = useState(inicial.paso ?? 1);
  const [categoria, setCategoria] = useState(inicial.categoria ?? null);
  const [ubicacion, setUbicacion] = useState(inicial.ubicacion ?? null);
  const [afectaciones, setAfectaciones] = useState(inicial.afectaciones ?? []);
  const [gravedad, setGravedad] = useState(inicial.gravedad ?? null);
  const [peligro, setPeligro] = useState(inicial.peligro ?? null);
  const [foto, setFoto] = useState(inicial.foto ?? null);
  const [nota, setNota] = useState(inicial.nota ?? '');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');

  // Se guarda lo que se lleva llenado; al enviar o empezar otro reporte se borra
  useEffect(() => {
    if (paso > 1 && paso < 4) guardarBorrador({ paso, categoria, ubicacion, afectaciones, gravedad, peligro, foto, nota });
  }, [paso, categoria, ubicacion, afectaciones, gravedad, peligro, foto, nota]);

  const reiniciar = () => {
    borrarBorrador();
    setPaso(1); setCategoria(null); setUbicacion(null); setAfectaciones([]); setGravedad(null);
    setPeligro(null); setFoto(null); setNota(''); setResultado(null); setError('');
  };

  const elegirCategoria = (id) => {
    setCategoria(id);
    setPaso(2);
  };

  const alternar = (id) => setAfectaciones((actual) => (actual.includes(id) ? actual.filter((a) => a !== id) : [...actual, id]));

  const listoPaso2 = Boolean(ubicacion?.cod) && Boolean(gravedad) && peligro !== null;

  const enviarReporte = async () => {
    setEnviando(true);
    setError('');
    try {
      const reporte = await crearReporte({
        categoria,
        afectaciones,
        gravedad,
        personas_en_peligro: peligro,
        cod_parroquia: ubicacion.cod,
        ubicacion: ubicacion.lat == null ? null : {
          lat: ubicacion.lat, lon: ubicacion.lon, precision_m: ubicacion.precision, origen: ubicacion.origen,
        },
        lugar: { parroquia: ubicacion.parroquia, canton: ubicacion.canton, provincia: ubicacion.provincia },
        fecha_evento: new Date().toISOString(),
        descripcion: nota.trim() || null,
        foto,
      });
      borrarBorrador();
      setResultado(reporte);
      setPaso(4);
    } catch (e) {
      setError(e.message || 'No se pudo guardar el reporte');
    } finally {
      setEnviando(false);
    }
  };

  if (paso === 4 && resultado) {
    return <Resultado reporte={resultado} alNuevo={reiniciar} alVerMisReportes={alVerMisReportes} />;
  }

  return (
    <section className="reporte surface" aria-labelledby="reporte-titulo">
      <header className="reporte-cabecera">
        {paso > 1 && (
          <button type="button" className="icon-button" onClick={() => setPaso(paso - 1)} aria-label="Volver al paso anterior">
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
        )}
        <div>
          <p className="eyebrow">PASO {paso} DE 3</p>
          <h2 id="reporte-titulo">{PASOS[paso - 1]}</h2>
        </div>
        {categoria && paso > 1 && <ChipCategoria id={categoria} />}
      </header>
      <ol className="reporte-progreso" aria-hidden="true">
        {PASOS.map((p, i) => <li key={p} className={i < paso ? 'hecho' : ''} />)}
      </ol>

      {paso === 1 && (
        <div className="reporte-categorias" role="group" aria-label="Tipo de evento">
          {CATEGORIAS.map(({ id, nombre, detalle, Icono, tono }) => (
            <button key={id} type="button" className={`categoria-boton tono-${tono}`} onClick={() => elegirCategoria(id)}>
              <span className="categoria-icono"><Icono size={30} strokeWidth={1.7} aria-hidden="true" /></span>
              <strong>{nombre}</strong>
              <small>{detalle}</small>
            </button>
          ))}
        </div>
      )}

      {paso === 2 && (
        <div className="reporte-cuerpo">
          <Ubicacion valor={ubicacion} alCambiar={setUbicacion} />

          <fieldset className="reporte-grupo">
            <legend>¿Hay personas en peligro ahora?</legend>
            <div className="opciones-dos">
              <button type="button" className={`opcion ${peligro === true ? 'activa peligro' : ''}`} aria-pressed={peligro === true} onClick={() => setPeligro(true)}>Sí</button>
              <button type="button" className={`opcion ${peligro === false ? 'activa' : ''}`} aria-pressed={peligro === false} onClick={() => setPeligro(false)}>No</button>
            </div>
            {peligro && (
              <a className="boton-emergencia" href="tel:911">
                <PhoneCall size={22} aria-hidden="true" />
                <span><strong>Llamar al 911</strong><small>Si hay vidas en riesgo, llama primero. Luego termina el reporte.</small></span>
              </a>
            )}
          </fieldset>

          <fieldset className="reporte-grupo">
            <legend>¿Qué tan grave es?</legend>
            <div className="opciones-tres">
              {GRAVEDADES.map((g) => (
                <button key={g.id} type="button" className={`opcion gravedad-${g.id} ${gravedad === g.id ? 'activa' : ''}`}
                  aria-pressed={gravedad === g.id} onClick={() => setGravedad(g.id)}>
                  <span className="gravedad-punto" aria-hidden="true" />
                  <strong>{g.nombre}</strong>
                  <small>{g.detalle}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="reporte-grupo">
            <legend>¿Qué se afectó? <small>(puedes marcar varios)</small></legend>
            <div className="opciones-chips">
              {AFECTACIONES.map(({ id, nombre, Icono }) => (
                <button key={id} type="button" className={`chip ${afectaciones.includes(id) ? 'activa' : ''}`}
                  aria-pressed={afectaciones.includes(id)} onClick={() => alternar(id)}>
                  <Icono size={17} aria-hidden="true" /> {nombre}
                </button>
              ))}
            </div>
          </fieldset>

          <button type="button" className="button button-primary reporte-siguiente" disabled={!listoPaso2} onClick={() => setPaso(3)}>
            Continuar
          </button>
          {!listoPaso2 && <p className="reporte-ayuda">Falta: {[!ubicacion?.cod && 'ubicación', peligro === null && 'personas en peligro', !gravedad && 'gravedad'].filter(Boolean).join(', ')}.</p>}
        </div>
      )}

      {paso === 3 && (
        <div className="reporte-cuerpo">
          <Foto valor={foto} alCambiar={setFoto} />

          <label className="field reporte-nota">
            <span>¿Algo más? <small>(opcional)</small></span>
            <textarea rows={2} maxLength={LARGO_NOTA} value={nota} onChange={(e) => setNota(e.target.value)}
              placeholder="Ej.: el río se llevó el puente de la entrada" />
            <small className="contador">{nota.length}/{LARGO_NOTA}</small>
          </label>

          <Resumen categoria={categoria} ubicacion={ubicacion} gravedad={gravedad} afectaciones={afectaciones} peligro={peligro} />

          {error && <p className="login-error" role="alert"><TriangleAlert size={15} aria-hidden="true" /> {error}</p>}
          <button type="button" className="button button-primary reporte-enviar" disabled={enviando} onClick={enviarReporte}>
            <Send size={19} aria-hidden="true" /> {enviando ? 'Enviando…' : 'Enviar reporte'}
          </button>
        </div>
      )}
    </section>
  );
}

function ChipCategoria({ id }) {
  const c = buscarCategoria(id);
  return <span className={`reporte-chip-categoria tono-${c.tono}`}><c.Icono size={15} aria-hidden="true" /> {c.nombre}</span>;
}

// Ubicación: GPS automático y, si falla o la persona quiere, selección manual de la parroquia
function Ubicacion({ valor, alCambiar }) {
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [manual, setManual] = useState(false);
  const pedido = useRef(false);

  const detectar = async () => {
    setBuscando(true);
    setAviso('');
    try {
      const gps = await leerGps();
      const cercana = parroquiaCercana(gps.lat, gps.lon);
      if (cercana) {
        alCambiar({ ...gps, cod: cercana.cod, parroquia: cercana.parroquia, canton: cercana.canton, provincia: cercana.provincia, origen: 'gps' });
        setManual(false);
      } else {
        alCambiar({ ...gps, cod: null, origen: 'gps' });
        setAviso('No encontramos una parroquia cerca de tu ubicación. Elígela abajo.');
        setManual(true);
      }
    } catch (e) {
      setAviso(e.message);
      setManual(true);
    } finally {
      setBuscando(false);
    }
  };

  // Al entrar al paso se pide el GPS una sola vez
  useEffect(() => {
    if (pedido.current || valor?.cod) return;
    pedido.current = true;
    detectar();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <fieldset className="reporte-grupo">
      <legend>¿Dónde?</legend>
      <div className="ubicacion-tarjeta">
        <span className="ubicacion-icono"><MapPin size={22} aria-hidden="true" /></span>
        <div className="ubicacion-texto" aria-live="polite">
          {buscando && <strong>Buscando tu ubicación…</strong>}
          {!buscando && valor?.cod && (
            <>
              <strong>{valor.parroquia}</strong>
              <small>{valor.canton}, {valor.provincia}{valor.origen === 'gps' && valor.precision ? ` · GPS ±${valor.precision} m` : ' · elegida a mano'}</small>
            </>
          )}
          {!buscando && !valor?.cod && <strong>Sin ubicación</strong>}
        </div>
        <button type="button" className="button button-secondary" onClick={detectar} disabled={buscando}>
          <LocateFixed size={16} aria-hidden="true" /> GPS
        </button>
      </div>
      {aviso && <p className="reporte-aviso" role="status">{aviso}</p>}
      {!manual && valor?.cod && (
        <button type="button" className="enlace" onClick={() => setManual(true)}>No es aquí, elegir otra parroquia</button>
      )}
      {manual && <SelectorParroquia valor={valor} alCambiar={alCambiar} />}
    </fieldset>
  );
}

function SelectorParroquia({ valor, alCambiar }) {
  const [provincia, setProvincia] = useState(valor?.provincia ?? '');
  const [canton, setCanton] = useState(valor?.canton ?? '');
  const elegir = (cod) => {
    const p = buscarParroquia(cod);
    if (!p) return;
    // Si había GPS se conservan las coordenadas, pero la parroquia la decide la persona
    alCambiar({ lat: valor?.lat ?? null, lon: valor?.lon ?? null, precision: valor?.precision ?? null,
      cod: p.cod, parroquia: p.parroquia, canton: p.canton, provincia: p.provincia, origen: 'manual' });
  };
  return (
    <div className="selector-parroquia">
      <label className="field"><span>Provincia</span>
        <select value={provincia} onChange={(e) => { setProvincia(e.target.value); setCanton(''); }}>
          <option value="">Elegir…</option>
          {PROVINCIAS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </label>
      <label className="field"><span>Cantón</span>
        <select value={canton} disabled={!provincia} onChange={(e) => setCanton(e.target.value)}>
          <option value="">Elegir…</option>
          {provincia && cantonesDe(provincia).map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="field"><span>Parroquia</span>
        <select value={valor?.origen === 'manual' ? valor.cod : ''} disabled={!canton} onChange={(e) => elegir(e.target.value)}>
          <option value="">Elegir…</option>
          {canton && parroquiasDe(provincia, canton).map((p) => <option key={p.cod} value={p.cod}>{p.parroquia}</option>)}
        </select>
      </label>
    </div>
  );
}

function Foto({ valor, alCambiar }) {
  const entrada = useRef(null);
  const [error, setError] = useState('');
  const usar = async (archivo) => {
    setError('');
    try {
      alCambiar(await comprimirFoto(archivo));
    } catch (err) {
      setError(err.message);
    }
  };
  const leer = (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (archivo) usar(archivo);
  };
  const desdeRuta = async (webPath) => usar(await (await fetch(webPath)).blob());

  // En la APK la foto se toma con la cámara nativa. Si Android cerró la app mientras la cámara estaba
  // abierta, la foto llega al volver como "appRestoredResult"
  useEffect(() => {
    if (!esApp()) return undefined;
    const escucha = AppNativa.addListener('appRestoredResult', (r) => {
      if (r.pluginId === 'Camera' && r.success && r.data?.webPath) desdeRuta(r.data.webPath);
    });
    return () => { escucha.then((e) => e.remove()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tomar = async () => {
    if (!esApp()) {
      entrada.current?.click();
      return;
    }
    try {
      const imagen = await CamaraNativa.getPhoto({
        source: CameraSource.Prompt, resultType: CameraResultType.Uri, quality: 80,
        promptLabelHeader: 'Foto del evento', promptLabelPhoto: 'Elegir de la galería',
        promptLabelPicture: 'Tomar foto', promptLabelCancel: 'Cancelar',
      });
      if (imagen.webPath) await desdeRuta(imagen.webPath);
    } catch (err) {
      if (!/cancel/i.test(err?.message ?? '')) setError('No se pudo usar la cámara. Inténtalo de nuevo.');
    }
  };
  return (
    <div className="reporte-grupo">
      <span className="reporte-etiqueta">Foto <small>(opcional, ayuda a validar)</small></span>
      {valor ? (
        <div className="foto-vista">
          <img src={valor} alt="Foto del evento" />
          <button type="button" className="button button-secondary" onClick={() => alCambiar(null)}>
            <Trash2 size={16} aria-hidden="true" /> Quitar
          </button>
        </div>
      ) : (
        <button type="button" className="foto-boton" onClick={tomar}>
          <Camera size={28} aria-hidden="true" />
          <span>Tomar foto</span>
        </button>
      )}
      <input ref={entrada} type="file" accept="image/*" capture="environment" className="oculto" onChange={leer} tabIndex={-1} />
      {error && <p className="reporte-aviso" role="alert">{error}</p>}
    </div>
  );
}

function Resumen({ categoria, ubicacion, gravedad, afectaciones, peligro }) {
  const c = buscarCategoria(categoria);
  const g = GRAVEDADES.find((x) => x.id === gravedad);
  const nombres = AFECTACIONES.filter((a) => afectaciones.includes(a.id)).map((a) => a.nombre);
  return (
    <dl className="reporte-resumen">
      <div><dt>Evento</dt><dd>{c.nombre}</dd></div>
      <div><dt>Lugar</dt><dd>{ubicacion.parroquia}, {ubicacion.canton}</dd></div>
      <div><dt>Gravedad</dt><dd>{g.nombre}</dd></div>
      <div><dt>Afectó</dt><dd>{nombres.length ? nombres.join(', ') : 'Sin indicar'}</dd></div>
      <div><dt>Personas en peligro</dt><dd>{peligro ? 'Sí' : 'No'}</dd></div>
    </dl>
  );
}

// Pantalla final: lo que respondió el modelo o, sin conexión, que quedó guardado
export function Resultado({ reporte, alNuevo, alVerMisReportes }) {
  const { envio } = reporte;
  let Icono = Clock;
  let tono = 'revision';
  let titulo = 'Reporte recibido';
  let texto = 'Un operador lo revisará. Si más personas reportan lo mismo cerca, se confirma antes.';
  if (envio.estado === 'enviado' && envio.validacion === 'probable') {
    Icono = CircleCheck; tono = 'probable';
    texto = 'Coincide con lo que se espera en tu zona y la lluvia de estos días. Las autoridades ya lo ven.';
  } else if (envio.estado === 'pendiente') {
    Icono = WifiOff; tono = 'pendiente'; titulo = 'Guardado sin conexión';
    texto = 'Tu reporte quedó guardado en este celular y se enviará solo cuando vuelva la señal.';
  } else if (envio.estado === 'error') {
    Icono = TriangleAlert; tono = 'error'; titulo = 'No se pudo enviar';
    texto = envio.mensaje || 'Revisa tus datos e inténtalo de nuevo desde "Mis reportes".';
  }
  return (
    <section className={`reporte surface reporte-resultado resultado-${tono}`} aria-live="polite">
      <span className="resultado-icono"><Icono size={44} strokeWidth={1.6} aria-hidden="true" /></span>
      <h2>{titulo}</h2>
      {envio.estado === 'enviado' && (
        <p className="resultado-estado">{envio.validacion === 'probable' ? 'Probable' : 'En revisión'}</p>
      )}
      <p>{texto}</p>
      <div className="resultado-acciones">
        <button type="button" className="button button-primary" onClick={alNuevo}>Hacer otro reporte</button>
        <button type="button" className="button button-secondary" onClick={alVerMisReportes}>Ver mis reportes</button>
      </div>
    </section>
  );
}
