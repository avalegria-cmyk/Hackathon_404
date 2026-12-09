import { createApp, BASE_PATH } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { pool } from './db/client';

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info(`tramites-service escuchando en http://localhost:${env.PORT}${BASE_PATH} (docs: ${BASE_PATH}/docs)`);
});

const apagar = async (senal: string) => {
  logger.info(`${senal} recibido, cerrando...`);
  server.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGTERM', () => apagar('SIGTERM'));
process.on('SIGINT', () => apagar('SIGINT'));
