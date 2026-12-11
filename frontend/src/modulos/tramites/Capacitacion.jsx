import { useEffect, useState } from 'react';
import { CircleCheck, CircleX } from 'lucide-react';
import { tramitesApi } from './api.js';
import { useCarga } from './useCarga.js';
import { Cargando, ErrorCaja, IconoDato } from './Comunes.jsx';
import { urlServidor } from '../../servidor.js';

const FASES = [
  { id: 'ANTES', nombre: 'Antes', detalle: 'Prepárese' },
  { id: 'DURANTE', nombre: 'Durante', detalle: 'Póngase a salvo' },
  { id: 'DESPUES', nombre: 'Después', detalle: 'Recupérese' },
];

const VIDEOS = {
  ANTES: {
    src: '/videos/antes.mp4',
    titulo: 'Prevención de inundaciones',
    descripcion: 'Prepárate y protege a tu familia antes de una inundación.',
  },
  DURANTE: {
    src: '/videos/durante.mp4',
    titulo: 'Protocolo de evacuación',
    descripcion: 'Sigue estas indicaciones para evacuar y mantenerte a salvo durante una inundación.',
  },
  DESPUES: {
    src: '/videos/despues.mp4',
    titulo: 'Plan de retorno seguro a casa',
    descripcion: 'Recomendaciones para regresar a casa después de una inundación.',
  },
};

// Qué hacer antes, durante y después de una crecida, con un quiz por fase
export default function Capacitacion({ faseInicial }) {
  const [elegida, setElegida] = useState(faseInicial);
  const [sugerida, setSugerida] = useState('ANTES');

  useEffect(() => {
    if (faseInicial) setElegida(faseInicial);
  }, [faseInicial]);

  // Si hay una alerta activa, el backend sugiere la fase DURANTE
  useEffect(() => {
    tramitesApi.alertaActiva().then((r) => r?.faseSugerida && setSugerida(r.faseSugerida), () => {});
  }, []);

  const fase = elegida ?? sugerida;
  const video = VIDEOS[fase];
  const contenido = useCarga(() => tramitesApi.capacitacion(fase), [fase]);

  return (
    <>
      <div role="tablist" aria-label="Fases" className="tr-fases">
        {FASES.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={fase === f.id}
            className={`tr-fase tr-fase-${f.id.toLowerCase()} ${fase === f.id ? 'activa' : ''}`}
            onClick={() => setElegida(f.id)}
          >
            <strong>{f.nombre}</strong>
            <small>{f.detalle}</small>
          </button>
        ))}
      </div>

      {video ? (
        <section className="surface tr-video" aria-labelledby="tr-video-titulo">
          <h2 id="tr-video-titulo">{video.titulo}</h2>
          <p>{video.descripcion}</p>
          <video key={video.src} controls playsInline preload="metadata" aria-label={video.titulo}>
            <source src={`${urlServidor()}${video.src}`} type="video/mp4" />
            Tu navegador no puede reproducir este video. <a href={`${urlServidor()}${video.src}`}>Ábrelo aquí</a>.
          </video>
        </section>
      ) : null}

      {contenido.cargando && <Cargando />}
      <ErrorCaja error={contenido.error} />
      <div className="tr-rejilla">
        {contenido.datos?.map((c) => (
          <article key={c.id} className="surface tr-tarjeta">
            <div className="tr-tarjeta-titulo">
              <span className="tr-icono"><IconoDato nombre={c.icono} /></span>
              <h2>{c.titulo}</h2>
            </div>
            <p>{c.resumen}</p>
            <ul className="tr-lista-check">
              {c.pasos.map((p) => (
                <li key={p}><CircleCheck aria-hidden="true" size={16} /> {p}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <Quiz fase={fase} />
    </>
  );
}

function Quiz({ fase }) {
  const preguntas = useCarga(() => tramitesApi.quiz(fase), [fase]);
  const [respuestas, setRespuestas] = useState({});
  const [resultado, setResultado] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setRespuestas({});
    setResultado(null);
    setError(null);
  }, [fase]);

  const lista = preguntas.datos ?? [];
  if (!lista.length) return null;

  const porId = new Map(resultado?.resultados.map((r) => [r.preguntaId, r]));
  const completo = lista.every((p) => respuestas[p.id] !== undefined);

  const calificar = async () => {
    setEnviando(true);
    setError(null);
    try {
      setResultado(
        await tramitesApi.evaluarQuiz(Object.entries(respuestas).map(([preguntaId, opcion]) => ({ preguntaId: Number(preguntaId), opcion }))),
      );
    } catch (e) {
      setError(e);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="surface tr-quiz">
      <h2>Ponga a prueba lo aprendido</h2>
      <p className="tr-texto-suave">Responda y el sistema le dirá en qué acertó.</p>

      <ol>
        {lista.map((p, i) => {
          const r = porId.get(p.id);
          return (
            <li key={p.id}>
              <p className="tr-enunciado">{i + 1}. {p.enunciado}</p>
              <div className="tr-opciones">
                {p.opciones.map((op, idx) => {
                  const marcada = respuestas[p.id] === idx;
                  const correcta = r && r.opcionCorrecta === idx;
                  const fallo = r && marcada && !r.correcta;
                  return (
                    <label key={op} className={`tr-opcion ${correcta ? 'correcta' : fallo ? 'fallo' : marcada ? 'marcada' : ''}`}>
                      <input
                        type="radio"
                        name={`pregunta-${p.id}`}
                        disabled={Boolean(resultado)}
                        checked={marcada}
                        onChange={() => setRespuestas({ ...respuestas, [p.id]: idx })}
                      />
                      {op}
                      {correcta && <CircleCheck aria-hidden="true" size={16} />}
                      {fallo && <CircleX aria-hidden="true" size={16} />}
                    </label>
                  );
                })}
              </div>
              {r && <p className="tr-explicacion">{r.explicacion}</p>}
            </li>
          );
        })}
      </ol>

      <ErrorCaja error={error} />
      <div className="tr-acciones">
        {resultado ? (
          <>
            <strong className="tr-puntaje">{resultado.aciertos}/{resultado.total} correctas ({resultado.porcentaje}%)</strong>
            <button type="button" className="button button-secondary" onClick={() => { setRespuestas({}); setResultado(null); }}>
              Intentar de nuevo
            </button>
          </>
        ) : (
          <button type="button" className="button button-primary" disabled={!completo || enviando} onClick={calificar}>
            {enviando ? 'Calificando…' : 'Calificar'}
          </button>
        )}
      </div>
    </section>
  );
}
