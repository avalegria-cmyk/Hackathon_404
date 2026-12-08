import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, Vite reenvía cada prefijo /api al microservicio que lo atiende.
// Así el navegador solo habla con un origen y no hace falta abrir CORS en los servicios
const servicios = {
  '/api/auth': 4000,
  '/api/alertas': 4001,
  '/api/tramites': 4002,
  '/api/puntos-seguros': 4003,
  '/api/reportes': 4004,
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      Object.entries(servicios).map(([ruta, puerto]) => [ruta, `http://localhost:${puerto}`]),
    ),
  },
});
