import 'dotenv/config';
import { z } from 'zod';

const vacioComoIndefinido = (v: unknown) => (v === '' ? undefined : v);

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4002),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:8080'),
  /** Secreto compartido con servicio-auth para validar los tokens (lo pasa Docker Compose). */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  AUTH_URL: z.string().default('http://servicio-auth:4000'),
  /** Roles del servicio-auth que pueden administrar el catálogo, separados por coma. */
  ADMIN_ROLES: z.string().default('ADMIN'),
  /** Clave compartida para que el Módulo 1 envíe alertas. Opcional: sin ella el webhook responde 503. */
  SERVICE_API_KEY: z.preprocess(vacioComoIndefinido, z.string().min(8, 'SERVICE_API_KEY debe tener al menos 8 caracteres').optional()),
  LOG_LEVEL: z.string().default('info'),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Variables de entorno inválidas:', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  adminRoles: parsed.data.ADMIN_ROLES.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
};
