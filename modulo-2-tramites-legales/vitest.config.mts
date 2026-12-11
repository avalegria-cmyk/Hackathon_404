import 'dotenv/config';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'secreto-de-pruebas-con-al-menos-32-caracteres',
      SERVICE_API_KEY: 'clave-de-servicio-de-pruebas',
    },
    fileParallelism: false,
  },
});
