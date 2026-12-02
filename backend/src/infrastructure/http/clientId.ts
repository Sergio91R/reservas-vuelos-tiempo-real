import { Request } from 'express';
import { RequestValidationError } from './validation';

export const CLIENT_ID_HEADER = 'X-Client-Id';

/**
 * El front genera un UUID al primer uso y lo guarda en localStorage, así
 * sobrevive a recargas y reconexiones. Se acepta cualquier token de 8-64
 * caracteres seguros para no atar el backend a un formato concreto.
 */
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/** Para endpoints que lo exigen (bloquear, liberar, confirmar). */
export function requireClientId(req: Request): string {
  const clientId = optionalClientId(req);
  if (!clientId) {
    throw new RequestValidationError(`Falta el header ${CLIENT_ID_HEADER} (8-64 caracteres: letras, números, - o _).`);
  }
  return clientId;
}

/** Para endpoints donde es opcional (detalle del vuelo: calcula myLockedSeatIds). */
export function optionalClientId(req: Request): string | undefined {
  const value = req.get(CLIENT_ID_HEADER);
  return value && CLIENT_ID_PATTERN.test(value) ? value : undefined;
}
