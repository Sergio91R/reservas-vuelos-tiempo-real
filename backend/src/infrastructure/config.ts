import 'dotenv/config';
import { DEFAULT_LOCK_SWEEP_INTERVAL_MS, DEFAULT_SEAT_LOCK_DURATION_MS } from '../shared/constants';

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Variable de entorno ${name} inválida: "${raw}" (se esperaba un entero positivo).`);
  }
  return value;
}

export const DEFAULT_ADMIN_USERNAME = 'admin';
export const DEFAULT_ADMIN_PASSWORD = 'admin123';

/** Configuración leída de variables de entorno (.env), con valores por defecto. */
export const config = {
  port: positiveInt('PORT', 3000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:4200',
  /** Útil para la demo: p. ej. 30000 para ver vencer un bloqueo en 30 s. */
  seatLockDurationMs: positiveInt('SEAT_LOCK_DURATION_MS', DEFAULT_SEAT_LOCK_DURATION_MS),
  lockSweepIntervalMs: positiveInt('LOCK_SWEEP_INTERVAL_MS', DEFAULT_LOCK_SWEEP_INTERVAL_MS),
  /**
   * HU4: credenciales del administrador del dashboard. Los valores por
   * defecto son solo para la demo local; server.ts avisa si se usan.
   */
  admin: {
    username: process.env.ADMIN_USERNAME || DEFAULT_ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD,
    sessionTtlMs: positiveInt('ADMIN_SESSION_TTL_MS', 8 * 60 * 60 * 1000),
  },
};

export const usesDefaultAdminPassword = (cfg: AppConfig): boolean => cfg.admin.password === DEFAULT_ADMIN_PASSWORD;

export type AppConfig = typeof config;
