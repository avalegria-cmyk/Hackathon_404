import { useState } from 'react';
import { Check, ExternalLink, Globe, LocateFixed, MapPin, Printer, Route, TriangleAlert, Wallet } from 'lucide-react';
import { tramitesApi } from './api.js';
import { useCarga } from './useCarga.js';
import { textoUbicacion, useUbicacion } from './useUbicacion.js';
import { Cargando, Categoria, ErrorCaja, IconoDato } from './Comunes.jsx';
import { imprimir } from '../../imprimir.js';

// El ciudadano marca lo que perdió y recibe su plan de trámites en orden
export default function Asistente({ ir }) {
  const perdidas = useCarga(() => tramitesApi.perdidas(), []);
  const [seleccion, setSeleccion] = useState([]);
  const { ubicacion, cargando: buscando, error: errorGps, pedir } = useUbicacion();
  const [plan, setPlan] = useState(null);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState(null);

  const alternar = (clave) => setSeleccion((s) => (s.includes(clave) ? s.filter((x) => x !== clave) : [...s, clave]));

  const generar = async () => {
    setGenerando(true);
    setError(null);
    try {
      setPlan(await tramitesApi.plan({ perdidas: seleccion, ...(ubicacion ? { lat: ubicacion.lat, lng: ubicacion.lng } : {}) }));
    } catch (e) {
      setError(e);
    } finally {
      setGenerando(false);
    }
  };

  return (
    <>
      <section className="tr-no-imprimir">
        <h2 className="tr-subtitulo">1. Seleccione lo que perdió</h2>
        {perdidas.cargando && <Cargando />}
        <ErrorCaja error={perdidas.error} />
        <div className="tr-perdidas">
          {perdidas.datos?.map((p) => {
            const activa = seleccion.includes(p.clave);
            return (
              <button key={p.clave} type="button" aria-pressed={activa} className={`surface tr-perdida ${activa ? 'activa' : ''}`} onClick={() => alternar(p.clave)}>
                <IconoDato nombre={p.icono} />
                <span>{p.etiqueta}</span>
                {activa && <Check aria-hidden="true" size={16} className="tr-perdida-check" />}
              </button>
            );
          })}
        </div>

        <h2 className="tr-subtitulo">2. (Opcional) Use su ubicación para encontrar la oficina más cercana</h2>
        <div className="tr-fila">
          <button type="button" className="button button-secondary" onClick={pedir}>
            <LocateFixed aria-hidden="true" size={16} /> {buscando ? 'Buscando…' : ubicacion ? 'Actualizar ubicación' : 'Usar mi ubicación'}
          </button>
          {ubicacion && <span className="tr-texto-suave">{textoUbicacion(ubicacion.fuente)}</span>}
          {errorGps && <span className="tr-texto-aviso">{errorGps}</span>}
        </div>

        <button type="button" className="button button-primary tr-boton-grande" disabled={!seleccion.length || generando} onClick={generar}>
          {generando ? 'Armando su plan…' : 'Ver mi plan de trámites'}
        </button>
        <ErrorCaja error={error} />
      </section>

      {plan && (
        <section className="tr-plan">
          <div className="tr-plan-cabecera">
            <div>
              <h2>Su plan: {plan.totalPasos} pasos</h2>
              <p className="tr-texto-suave">Hágalos en este orden: los primeros son requisito de los siguientes.</p>
            </div>
            <button type="button" className="button button-secondary tr-no-imprimir" onClick={() => imprimir('Guía del trámite')}>
              <Printer aria-hidden="true" size={16} /> Imprimir o guardar PDF
            </button>
          </div>

          <div className="tr-consejos">
            {plan.consejos.map((c) => (
              <p key={c}><TriangleAlert aria-hidden="true" size={16} /> {c}</p>
            ))}
          </div>

          <ol className="tr-pasos">
            {plan.pasos.map((paso) => (
              <Paso key={paso.tramite.slug} paso={paso} origen={ubicacion} ir={ir} />
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function Paso({ paso, origen, ir }) {
  const { tramite: t, masCercana: inst } = paso;
  return (
    <li className="tr-paso">
      <span className="tr-paso-numero">{paso.orden}</span>
      <article className="surface tr-tarjeta">
        <div className="tr-fila">
          <Categoria categoria={t.categoria} />
          <small className="tr-texto-suave">{t.modalidad}</small>
        </div>
        <h3>{t.nombre}</h3>
        <p>{t.descripcion}</p>

        <div className="tr-dos-columnas">
          <div>
            <p className="tr-etiqueta">Requisitos</p>
            <ul className="tr-lista-check">
              {t.requisitos.map((r) => (
                <li key={r}><Check aria-hidden="true" size={16} /> {r}</li>
              ))}
            </ul>
            <p className="tr-costo"><Wallet aria-hidden="true" size={16} /> {t.costo}</p>
          </div>

          <div className="tr-recuadro">
            {inst ? (
              <>
                <p className="tr-etiqueta">Oficina más cercana</p>
                <strong>{inst.nombre}</strong>
                <p className="tr-con-icono"><MapPin aria-hidden="true" size={15} /> {inst.direccion}</p>
                {inst.horario && <p>Horario: {inst.horario}</p>}
                {inst.telefono && <p>Teléfono: {inst.telefono}</p>}
                {inst.distanciaKm != null && <p className="tr-distancia">A {inst.distanciaKm} km de usted</p>}
                {!inst.direccionVerificada && <span className="tr-pendiente">Dirección por confirmar</span>}
                <button type="button" className="button button-primary tr-no-imprimir" onClick={() => ir('mapa', { institucion: inst.slug, origen })}>
                  <Route aria-hidden="true" size={16} /> Cómo llegar
                </button>
              </>
            ) : paso.canalesEnLinea.length ? (
              <>
                <p className="tr-etiqueta">Se hace en línea</p>
                {paso.canalesEnLinea.map((c) => (
                  <a key={c.slug} href={c.web ?? '#'} target="_blank" rel="noreferrer" className="tr-enlace tr-con-icono">
                    <Globe aria-hidden="true" size={15} /> {c.nombre}
                  </a>
                ))}
              </>
            ) : t.instituciones.length ? (
              <>
                <p className="tr-etiqueta">Dónde</p>
                {t.instituciones.map((i) => <strong key={i.slug} className="tr-bloque">{i.nombre}</strong>)}
                <p className="tr-texto-suave">Active su ubicación para ver la más cercana.</p>
              </>
            ) : (
              <p>Se gestiona directamente con su aseguradora o bróker.</p>
            )}
          </div>
        </div>

        {t.notas && <p className="tr-nota">{t.notas}</p>}
        <div className="tr-fila tr-no-imprimir">
          <button type="button" className="tr-enlace" onClick={() => ir('tramite', { slug: t.slug })}>Ver pasos completos</button>
          {t.urlOficial && (
            <a href={t.urlOficial} target="_blank" rel="noreferrer" className="tr-enlace tr-con-icono">
              Fuente oficial <ExternalLink aria-hidden="true" size={13} />
            </a>
          )}
        </div>
      </article>
    </li>
  );
}
