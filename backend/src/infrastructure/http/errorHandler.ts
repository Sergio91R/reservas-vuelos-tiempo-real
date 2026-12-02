import { ErrorRequestHandler, RequestHandler } from 'express';
import { DomainError } from '../../shared/errors/DomainError';
import type { ApiErrorDto } from '@shared/contracts';
import { RequestValidationError } from './validation';
import { AuthenticationError } from './auth/requireAdmin';

/**
 * Traducción código de negocio -> código HTTP. Vive en infraestructura: el
 * dominio no sabe nada de HTTP, solo lanza errores con un `code` estable.
 */
const STATUS_BY_DOMAIN_CODE: Record<string, number> = {
  FLIGHT_NOT_FOUND: 404,
  SEAT_NOT_FOUND: 404,
  RESERVATION_NOT_FOUND: 404,
  NO_SEATS_SELECTED: 400,
  INVALID_LOCK_OWNER: 403,
  // 409 Conflict: la petición era válida, pero choca con el estado actual
  // (otro cliente ganó el asiento, el vuelo se canceló...).
  SEAT_NOT_AVAILABLE: 409,
  FLIGHT_NOT_BOOKABLE: 409,
  FLIGHT_DEPARTED: 409,
  INVALID_STATUS_CHANGE: 409,
};

const body = (code: string, message: string): ApiErrorDto => ({ error: { code, message } });

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json(body('ROUTE_NOT_FOUND', `No existe la ruta ${req.method} ${req.path}.`));
};

/**
 * Middleware final de errores. Express 5 captura automáticamente las
 * excepciones (también las de handlers async), así que los controllers no
 * necesitan try/catch: lanzan y esto responde.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof DomainError) {
    res.status(STATUS_BY_DOMAIN_CODE[err.code] ?? 400).json(body(err.code, err.message));
    return;
  }
  if (err instanceof AuthenticationError) {
    res.status(401).json(body(err.code, err.message));
    return;
  }
  if (err instanceof RequestValidationError) {
    res.status(400).json(body(err.code, err.message));
    return;
  }
  // JSON mal formado en el body (lo lanza express.json()).
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json(body('INVALID_JSON', 'El cuerpo de la petición no es un JSON válido.'));
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json(body('PAYLOAD_TOO_LARGE', 'El cuerpo de la petición es demasiado grande.'));
    return;
  }

  // Error inesperado (bug): se registra completo, pero al cliente no se le
  // filtran detalles internos (stack, rutas de archivos...).
  console.error('[http] Error no controlado:', err);
  res.status(500).json(body('INTERNAL_ERROR', 'Ocurrió un error inesperado. Intenta de nuevo.'));
};
