import { ArrowLeft, Check, Clock, ExternalLink, MapPin, Monitor, Wallet } from 'lucide-react';
import { tramitesApi } from './api.js';
import { useCarga } from './useCarga.js';
import { Cargando, Categoria, ErrorCaja } from './Comunes.jsx';

// Requisitos, pasos e instituciones de un trámite
export default function DetalleTramite({ slug, ir }) {
  const { datos: t, cargando, error } = useCarga(() => tramitesApi.tramite(slug), [slug]);

  const volver = (
    <button type="button" className="tr-enlace tr-con-icono tr-volver" onClick={() => ir('tramites')}>
      <ArrowLeft aria-hidden="true" size={15} /> Todos los trámites
    </button>
  );

  if (cargando) return <Cargando />;
  if (error || !t) return <>{volver}<ErrorCaja error={error ?? new Error('Trámite no encontrado')} /></>;

  return (
    <article className="tr-detalle">
      {volver}
      <Categoria categoria={t.categoria} />
      <h2 className="tr-detalle-titulo">{t.nombre}</h2>
      <p className="tr-texto-suave">{t.descripcion}</p>

      <div className="tr-datos">
        <Dato icono={<Wallet size={17} />} titulo="Costo" valor={t.costo} />
        <Dato icono={<Monitor size={17} />} titulo="Modalidad" valor={t.modalidad} />
        <Dato icono={<Clock size={17} />} titulo="Tiempo" valor={t.duracion ?? 'Variable'} />
      </div>

      <section className="surface tr-seccion">
        <h3>Requisitos</h3>
        <ul className="tr-lista-check">
          {t.requisitos.map((r) => <li key={r}><Check aria-hidden="true" size={16} /> {r}</li>)}
        </ul>
      </section>

      <section className="surface tr-seccion">
        <h3>Paso a paso</h3>
        <ol className="tr-numerados">
          {t.pasos.map((p, i) => <li key={p}><span>{i + 1}</span>{p}</li>)}
        </ol>
      </section>

      {t.notas && <p className="tr-nota">{t.notas}</p>}

      {t.instituciones.length > 0 && (
        <section className="tr-seccion-simple">
          <h3>Dónde se realiza</h3>
          {t.instituciones.map((i) => (
            <div key={i.slug} className="surface tr-oficina-detalle">
              <strong>{i.nombre}</strong>
              <p className="tr-con-icono"><MapPin aria-hidden="true" size={15} /> {i.direccion}</p>
              {i.horario && <p>Horario: {i.horario}</p>}
              {i.telefono && <p>Teléfono: {i.telefono}</p>}
              {!i.enLinea && (
                <button type="button" className="tr-enlace" onClick={() => ir('mapa', { institucion: i.slug })}>Ver en el mapa</button>
              )}
            </div>
          ))}
        </section>
      )}

      <footer className="tr-fuente">
        Fuente: {t.fuente}.{' '}
        {t.urlOficial && (
          <a href={t.urlOficial} target="_blank" rel="noreferrer" className="tr-enlace tr-con-icono">
            Ficha oficial <ExternalLink aria-hidden="true" size={12} />
          </a>
        )}
        <br />Información referencial: los requisitos y costos pueden cambiar; confirme con la institución.
      </footer>
    </article>
  );
}

function Dato({ icono, titulo, valor }) {
  return (
    <div className="surface tr-dato">
      <span className="tr-etiqueta tr-con-icono">{icono} {titulo}</span>
      <strong>{valor}</strong>
    </div>
  );
}
