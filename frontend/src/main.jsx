import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { aplicarTema, temaGuardado } from './tema.js';
import './tema-colores.css';
import './estilos.css';
import './tema.css';

// El modo se aplica antes de dibujar para que no parpadee
aplicarTema(temaGuardado());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
