import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { tramitesApi } from './api.js';
import { useCarga } from './useCarga.js';
import { CATEGORIAS, PERDIDAS, TIPOS_INSTITUCION } from './utilidades.js';
import { Cargando, ErrorCaja } from './Comunes.jsx';

// Panel del catálogo. Usa el token de la sesión del equipo; el backend exige el rol ADMIN
export default function Admin() {
  const [pestana, setPestana] = useState('tramites');
  return (
    <>
      <div className="tr-chips tr-filtros">
        <button type="button" className={`tr-chip ${pestana === 'tramites' ? 'activa' : ''}`} onClick={() => setPestana('tramites')}>Trámites</button>
        <button type="button" className={`tr-chip ${pestana === 'instituciones' ? 'activa' : ''}`} onClick={() => setPestana('instituciones')}>Instituciones</button>
      </div>
      {pestana === 'tramites' ? <AdminTramites /> : <AdminInstituciones />}
    </>
  );
}

const lineas = (s) => String(s ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
const textoONulo = (v) => (v ? String(v) : null);

function useGuardado(alTerminar) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const ejecutar = async (accion) => {
    setGuardando(true);
    setError(null);
    try {
      await accion();
      alTerminar();
    } catch (e) {
      setError(e);
    } finally {
      setGuardando(false);
    }
  };
  return { guardando, error, ejecutar };
}

function Campo({ etiqueta, ancho, children }) {
  return <label className={`field ${ancho ? 'tr-campo-ancho' : ''}`}>{etiqueta}{children}</label>;
}

function AdminTramites() {
  const lista = useCarga(() => tramitesApi.catalogo(), []);
  const insts = useCarga(() => tramitesApi.instituciones(), []);
  const [editando, setEditando] = useState(null);
  const { guardando, error, ejecutar } = useGuardado(() => { setEditando(null); lista.recargar(); });

  if (editando) {
    const t = editando === 'nuevo' ? null : editando;
    const enviar = (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      ejecutar(() =>
        tramitesApi.admin.guardarTramite(
          {
            slug: f.get('slug'),
            nombre: f.get('nombre'),
            descripcion: f.get('descripcion'),
            categoria: f.get('categoria'),
            costo: f.get('costo'),
            modalidad: f.get('modalidad'),
            duracion: textoONulo(f.get('duracion')),
            prioridad: Number(f.get('prioridad')),
            requisitos: lineas(f.get('requisitos')),
            pasos: lineas(f.get('pasos')),
            perdidas: f.getAll('perdidas'),
            notas: textoONulo(f.get('notas')),
            urlOficial: textoONulo(f.get('urlOficial')),
            fuente: f.get('fuente'),
            instituciones: f.getAll('instituciones'),
          },
          t?.slug,
        ),
      );
    };
    return (
      <form onSubmit={enviar} className="surface tr-formulario">
        <h2 className="tr-campo-ancho">{t ? `Editar: ${t.nombre}` : 'Nuevo trámite'}</h2>
        <Campo etiqueta="Slug"><input name="slug" defaultValue={t?.slug} required /></Campo>
        <Campo etiqueta="Nombre"><input name="nombre" defaultValue={t?.nombre} required /></Campo>
        <Campo etiqueta="Descripción" ancho><textarea name="descripcion" defaultValue={t?.descripcion} required /></Campo>
        <Campo etiqueta="Categoría">
          <select name="categoria" defaultValue={t?.categoria ?? 'DOCUMENTOS'}>
            {Object.entries(CATEGORIAS).map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Prioridad (menor = primero)"><input name="prioridad" type="number" defaultValue={t?.prioridad ?? 50} /></Campo>
        <Campo etiqueta="Costo"><input name="costo" defaultValue={t?.costo} required /></Campo>
        <Campo etiqueta="Modalidad"><input name="modalidad" defaultValue={t?.modalidad} required /></Campo>
        <Campo etiqueta="Duración"><input name="duracion" defaultValue={t?.duracion ?? ''} /></Campo>
        <Campo etiqueta="URL oficial"><input name="urlOficial" type="url" defaultValue={t?.urlOficial ?? ''} /></Campo>
        <Campo etiqueta="Requisitos (uno por línea)"><textarea name="requisitos" rows={5} defaultValue={t?.requisitos.join('\n')} /></Campo>
        <Campo etiqueta="Pasos (uno por línea)"><textarea name="pasos" rows={5} defaultValue={t?.pasos.join('\n')} /></Campo>
        <Campo etiqueta="Notas" ancho><input name="notas" defaultValue={t?.notas ?? ''} /></Campo>
        <Campo etiqueta="Fuente" ancho><input name="fuente" defaultValue={t?.fuente} required /></Campo>
        <fieldset className="tr-casillas">
          <legend>Pérdidas que lo activan</legend>
          {PERDIDAS.map((p) => (
            <label key={p}><input type="checkbox" name="perdidas" value={p} defaultChecked={t?.perdidas.includes(p)} /> {p}</label>
          ))}
        </fieldset>
        <fieldset className="tr-casillas">
          <legend>Instituciones</legend>
          {insts.datos?.map((i) => (
            <label key={i.slug}><input type="checkbox" name="instituciones" value={i.slug} defaultChecked={t?.instituciones.some((x) => x.slug === i.slug)} /> {i.nombre}</label>
          ))}
        </fieldset>
        <div className="tr-campo-ancho"><ErrorCaja error={error} /></div>
        <div className="tr-fila tr-campo-ancho">
          <button className="button button-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="button button-secondary" onClick={() => setEditando(null)}>Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <>
      <button type="button" className="button button-primary tr-boton-nuevo" onClick={() => setEditando('nuevo')}>
        <Plus aria-hidden="true" size={16} /> Nuevo trámite
      </button>
      {lista.cargando && <Cargando />}
      <ErrorCaja error={lista.error ?? error} />
      <div className="surface tr-tabla">
        <table>
          <thead><tr><th>Prioridad</th><th>Trámite</th><th>Categoría</th><th>Costo</th><th /></tr></thead>
          <tbody>
            {lista.datos?.map((t) => (
              <tr key={t.slug}>
                <td>{t.prioridad}</td>
                <td><strong>{t.nombre}</strong></td>
                <td>{CATEGORIAS[t.categoria]}</td>
                <td>{t.costo}</td>
                <td className="row-actions">
                  <button type="button" className="icon-button" onClick={() => setEditando(t)} aria-label={`Editar ${t.nombre}`}><Pencil size={15} /></button>
                  <button type="button" className="icon-button" onClick={() => window.confirm(`¿Eliminar "${t.nombre}"?`) && ejecutar(() => tramitesApi.admin.borrarTramite(t.slug))} aria-label={`Eliminar ${t.nombre}`}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function AdminInstituciones() {
  const lista = useCarga(() => tramitesApi.instituciones(), []);
  const [editando, setEditando] = useState(null);
  const { guardando, error, ejecutar } = useGuardado(() => { setEditando(null); lista.recargar(); });

  if (editando) {
    const i = editando === 'nuevo' ? null : editando;
    const numero = (v) => (v === '' || v == null ? null : Number(v));
    const enviar = (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      ejecutar(() =>
        tramitesApi.admin.guardarInstitucion(
          {
            slug: f.get('slug'),
            nombre: f.get('nombre'),
            siglas: textoONulo(f.get('siglas')),
            tipo: f.get('tipo'),
            direccion: f.get('direccion'),
            telefono: textoONulo(f.get('telefono')),
            horario: textoONulo(f.get('horario')),
            web: textoONulo(f.get('web')),
            enLinea: f.get('enLinea') === 'on',
            lat: numero(f.get('lat')),
            lng: numero(f.get('lng')),
            direccionVerificada: f.get('direccionVerificada') === 'on',
            coordenadasAproximadas: f.get('coordenadasAproximadas') === 'on',
            nota: textoONulo(f.get('nota')),
          },
          i?.slug,
        ),
      );
    };
    return (
      <form onSubmit={enviar} className="surface tr-formulario">
        <h2 className="tr-campo-ancho">{i ? `Editar: ${i.nombre}` : 'Nueva institución'}</h2>
        <Campo etiqueta="Slug"><input name="slug" defaultValue={i?.slug} required /></Campo>
        <Campo etiqueta="Nombre"><input name="nombre" defaultValue={i?.nombre} required /></Campo>
        <Campo etiqueta="Siglas"><input name="siglas" defaultValue={i?.siglas ?? ''} /></Campo>
        <Campo etiqueta="Tipo">
          <select name="tipo" defaultValue={i?.tipo ?? 'nacional'}>
            {TIPOS_INSTITUCION.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Dirección" ancho><input name="direccion" defaultValue={i?.direccion} required /></Campo>
        <Campo etiqueta="Teléfono"><input name="telefono" defaultValue={i?.telefono ?? ''} /></Campo>
        <Campo etiqueta="Horario"><input name="horario" defaultValue={i?.horario ?? ''} /></Campo>
        <Campo etiqueta="Web"><input name="web" type="url" defaultValue={i?.web ?? ''} /></Campo>
        <div className="field-row">
          <Campo etiqueta="Latitud"><input name="lat" type="number" step="any" defaultValue={i?.lat ?? ''} /></Campo>
          <Campo etiqueta="Longitud"><input name="lng" type="number" step="any" defaultValue={i?.lng ?? ''} /></Campo>
        </div>
        <Campo etiqueta="Nota" ancho><input name="nota" defaultValue={i?.nota ?? ''} /></Campo>
        <fieldset className="tr-casillas tr-campo-ancho">
          <label><input type="checkbox" name="enLinea" defaultChecked={i?.enLinea} /> Solo en línea</label>
          <label><input type="checkbox" name="direccionVerificada" defaultChecked={i?.direccionVerificada} /> Dirección verificada</label>
          <label><input type="checkbox" name="coordenadasAproximadas" defaultChecked={i?.coordenadasAproximadas ?? true} /> Coordenadas aproximadas</label>
        </fieldset>
        <div className="tr-campo-ancho"><ErrorCaja error={error} /></div>
        <div className="tr-fila tr-campo-ancho">
          <button className="button button-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="button button-secondary" onClick={() => setEditando(null)}>Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <>
      <button type="button" className="button button-primary tr-boton-nuevo" onClick={() => setEditando('nuevo')}>
        <Plus aria-hidden="true" size={16} /> Nueva institución
      </button>
      {lista.cargando && <Cargando />}
      <ErrorCaja error={lista.error ?? error} />
      <div className="surface tr-tabla">
        <table>
          <thead><tr><th>Institución</th><th>Dirección</th><th>Verificada</th><th /></tr></thead>
          <tbody>
            {lista.datos?.map((i) => (
              <tr key={i.slug}>
                <td><strong>{i.nombre}</strong></td>
                <td>{i.direccion}</td>
                <td>{i.direccionVerificada ? 'Sí' : 'Por confirmar'}</td>
                <td className="row-actions">
                  <button type="button" className="icon-button" onClick={() => setEditando(i)} aria-label={`Editar ${i.nombre}`}><Pencil size={15} /></button>
                  <button type="button" className="icon-button" onClick={() => window.confirm(`¿Eliminar "${i.nombre}"?`) && ejecutar(() => tramitesApi.admin.borrarInstitucion(i.slug))} aria-label={`Eliminar ${i.nombre}`}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
