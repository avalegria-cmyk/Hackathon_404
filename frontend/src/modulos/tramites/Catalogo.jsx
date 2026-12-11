import { useState } from 'react';
import { Search } from 'lucide-react';
import { tramitesApi } from './api.js';
import { useCarga } from './useCarga.js';
import { CATEGORIAS } from './utilidades.js';
import { Cargando, Categoria, ErrorCaja } from './Comunes.jsx';

// Todos los trámites con búsqueda y filtro por categoría
export default function Catalogo({ ir }) {
  const [categoria, setCategoria] = useState('');
  const [texto, setTexto] = useState('');
  const q = texto.trim().length >= 2 ? texto.trim() : '';
  const lista = useCarga(() => tramitesApi.catalogo({ categoria, q }), [categoria, q]);

  return (
    <>
      <div className="tr-fila tr-filtros">
        <label className="field tr-buscador">
          <span className="oculto">Buscar trámite</span>
          <Search aria-hidden="true" size={16} />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar: cédula, bono, escrituras…" />
        </label>
        <div className="tr-chips">
          <button type="button" className={`tr-chip ${!categoria ? 'activa' : ''}`} onClick={() => setCategoria('')}>Todas</button>
          {Object.entries(CATEGORIAS).map(([id, nombre]) => (
            <button key={id} type="button" className={`tr-chip ${categoria === id ? 'activa' : ''}`} onClick={() => setCategoria(id)}>{nombre}</button>
          ))}
        </div>
      </div>

      {lista.cargando && <Cargando />}
      <ErrorCaja error={lista.error} />
      {lista.datos?.length === 0 && <p className="tr-vacio">No hay trámites con ese filtro.</p>}
      <div className="tr-rejilla">
        {lista.datos?.map((t) => (
          <button key={t.slug} type="button" className="surface tr-tarjeta tr-tarjeta-boton" onClick={() => ir('tramite', { slug: t.slug })}>
            <Categoria categoria={t.categoria} />
            <h3>{t.nombre}</h3>
            <p className="tr-recorte">{t.descripcion}</p>
            <strong className="tr-costo">{t.costo}</strong>
          </button>
        ))}
      </div>
    </>
  );
}
