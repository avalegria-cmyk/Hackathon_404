import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { aplicarTema, temaGuardado } from './tema.js';
import { iniciarMalla } from './modulos/reportes/malla.js';
import './tema-colores.css';
import './estilos.css';
import './tema.css';

// El modo se aplica antes de dibujar para que no parpadee
aplicarTema(temaGuardado());

// En la APK: red mesh por Bluetooth / Wi-Fi Direct para que el SOS llegue aunque no haya internet
iniciarMalla();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
