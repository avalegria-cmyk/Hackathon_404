import { useState } from 'react';
import { Server } from 'lucide-react';
import Marca from './Marca.jsx';
import { guardarServidor, normalizar, probarServidor, urlServidor } from '../servidor.js';

// Solo en la APK: la primera vez (o al tocar "Cambiar servidor") se escribe dónde está el sistema
export default function ConfigServidor({ alListo }) {
  const [texto, setTexto] = useState(() => urlServidor().replace(/^http:\/\//, ''));
  const [probando, setProbando] = useState(false);
  const [error, setError] = useState('');

  const guardar = async (evento) => {
    evento.preventDefault();
    setError('');
    let url;
    try {
      url = normalizar(texto);
    } catch {
      setError('Escribe una dirección como 192.168.1.20:8080');
      return;
    }
    setProbando(true);
    try {
      await probarServidor(url);
      guardarServidor(url);
      alListo();
    } catch (e) {
      setError(e.message);
    } finally {
      setProbando(false);
    }
  };

  return (
    <main className="config-servidor">
      <Marca />
      <form className="surface config-servidor-tarjeta" onSubmit={guardar}>
        <span className="config-servidor-icono" aria-hidden="true"><Server size={22} /></span>
        <h1>¿Dónde está el servidor?</h1>
        <p>Escribe la dirección de la computadora donde corre el sistema. En las pruebas es la IP de la PC en el mismo Wi-Fi, con el puerto 8080.</p>
        <label className="field">
          <span>Dirección del servidor</span>
          <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder="192.168.1.20:8080" value={texto} onChange={(e) => setTexto(e.target.value)} required />
        </label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary" disabled={probando || !texto.trim()}>
          {probando ? 'Probando conexión…' : 'Conectar'}
        </button>
      </form>
    </main>
  );
}
