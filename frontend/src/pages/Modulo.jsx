import Encabezado from '../components/Encabezado.jsx';
import Icon from '../components/Icon.jsx';

// Pantalla provisional de cada módulo: muestra un esqueleto de carga hasta que el
// integrante conecte la pantalla real de su microservicio
export default function Modulo({ modulo }) {
  return (
    <>
      <Encabezado icono={modulo.icono} kicker={`MÓDULO ${modulo.numero}`} titulo={modulo.nombre}
        descripcion={modulo.descripcion} metrica="En construcción" />

      <div className="modulo-espacio">
        <section className="surface esqueleto-mapa" aria-hidden="true">
          <span className="esqueleto-onda" />
          <span className="esqueleto-onda onda-2" />
          <span className="esqueleto-pin"><Icon name={modulo.icono} size={22} /></span>
        </section>
        <section className="surface esqueleto-lista" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="esqueleto-fila">
              <span className="esqueleto bloque" />
              <span className="esqueleto-textos"><span className="esqueleto" /><span className="esqueleto corta" /></span>
            </div>
          ))}
        </section>
      </div>

      <div className="modulo-aviso" role="status">
        <span className="carga-giro" aria-hidden="true" />
        <span>
          <strong>Este módulo se está construyendo</strong>
          <small><Icon name="rama" size={13} /> Rama <code>{modulo.rama}</code></small>
        </span>
      </div>
    </>
  );
}
