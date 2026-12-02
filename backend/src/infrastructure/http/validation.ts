import type {
  AdminLoginRequestDto,
  ConfirmReservationRequestDto,
  FlightStatusDto,
  SearchFlightsQueryDto,
  UpdateFlightStatusRequestDto,
} from '@shared/contracts';

/**
 * Error de forma del request (400). No es un DomainError: no viola una
 * regla de negocio, simplemente el JSON que llegó está mal formado.
 */
export class RequestValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';
}

const fail = (message: string): never => {
  throw new RequestValidationError(message);
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function requiredString(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== 'string') return fail(`El campo "${field}" es obligatorio.`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    return fail(`El campo "${field}" debe tener entre ${min} y ${max} caracteres.`);
  }
  return trimmed;
}

function optionalQueryString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === '') return undefined;
  // Express entrega string[] si el parámetro viene repetido (?origin=a&origin=b).
  if (typeof value !== 'string') return fail(`El parámetro "${field}" debe aparecer una sola vez.`);
  return value.trim();
}

// ---------------------------------------------------------------------------

const IATA_CODE = /^[A-Za-z]{3}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/flights?origin=BOG&destination=MDE&date=2026-12-03 */
export function parseSearchQuery(query: Record<string, unknown>): SearchFlightsQueryDto {
  const origin = optionalQueryString(query.origin, 'origin');
  const destination = optionalQueryString(query.destination, 'destination');
  const date = optionalQueryString(query.date, 'date');

  if (origin && !IATA_CODE.test(origin)) fail('"origin" debe ser un código de aeropuerto de 3 letras (ej. BOG).');
  if (destination && !IATA_CODE.test(destination)) fail('"destination" debe ser un código de aeropuerto de 3 letras (ej. MDE).');
  if (date && (!ISO_DATE.test(date) || Number.isNaN(Date.parse(date)))) fail('"date" debe tener el formato yyyy-mm-dd.');

  return { origin, destination, date };
}

/** "Agotado" no es asignable: se deriva de la ocupación (ver `soldOut`). */
const SETTABLE_STATUSES: FlightStatusDto[] = ['SCHEDULED', 'DELAYED', 'CANCELLED'];

const MAX_REASON_LENGTH = 200;

/**
 * Valida la forma; las reglas de negocio (rango del retraso, cancelación
 * definitiva, vuelo ya salido) las aplica el dominio.
 */
export function parseUpdateFlightStatus(body: unknown): UpdateFlightStatusRequestDto {
  if (!isObject(body)) return fail('El cuerpo de la petición debe ser un objeto JSON.');
  const status = body.status as FlightStatusDto;
  if (!SETTABLE_STATUSES.includes(status)) {
    fail(`"status" debe ser uno de: ${SETTABLE_STATUSES.join(', ')}.`);
  }

  if (status === 'DELAYED') {
    if (typeof body.delayMinutes !== 'number' || !Number.isInteger(body.delayMinutes)) {
      fail('"delayMinutes" es obligatorio al retrasar: un número entero de minutos.');
    }
    return { status, delayMinutes: body.delayMinutes as number };
  }
  if (status === 'CANCELLED') {
    if (body.reason !== undefined && typeof body.reason !== 'string') fail('"reason" debe ser texto.');
    const reason = (body.reason as string | undefined)?.trim();
    if (reason && reason.length > MAX_REASON_LENGTH) fail(`"reason" admite máximo ${MAX_REASON_LENGTH} caracteres.`);
    return { status, reason: reason || undefined };
  }
  return { status: 'SCHEDULED' };
}

/** POST /api/admin/session */
export function parseAdminLogin(body: unknown): AdminLoginRequestDto {
  if (!isObject(body)) return fail('El cuerpo de la petición debe ser un objeto JSON.');
  // Sin trim en la contraseña: los espacios pueden ser parte de ella.
  if (typeof body.username !== 'string' || body.username.trim() === '') fail('"username" es obligatorio.');
  if (typeof body.password !== 'string' || body.password === '') fail('"password" es obligatorio.');
  const username = (body.username as string).trim();
  const password = body.password as string;
  if (username.length > 100 || password.length > 200) fail('Usuario o contraseña demasiado largos.');
  return { username, password };
}

// ---------------------------------------------------------------------------

/** Límite de asientos por compra: evita que un solo cliente acapare el vuelo. */
export const MAX_SEATS_PER_RESERVATION = 6;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseConfirmReservation(body: unknown): ConfirmReservationRequestDto {
  if (!isObject(body)) return fail('El cuerpo de la petición debe ser un objeto JSON.');

  const { seatIds, passenger, payment } = body;

  if (!Array.isArray(seatIds) || seatIds.length === 0) fail('"seatIds" debe ser una lista con al menos un asiento.');
  const ids = seatIds as unknown[];
  if (!ids.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)) {
    fail('"seatIds" solo puede contener identificadores de asiento.');
  }
  if (new Set(ids).size !== ids.length) fail('"seatIds" tiene asientos repetidos.');
  if (ids.length > MAX_SEATS_PER_RESERVATION) {
    fail(`Puedes reservar como máximo ${MAX_SEATS_PER_RESERVATION} asientos por compra.`);
  }

  if (!isObject(passenger)) return fail('"passenger" es obligatorio.');
  const fullName = requiredString(passenger.fullName, 'passenger.fullName', 3, 100);
  const email = requiredString(passenger.email, 'passenger.email', 5, 254);
  if (!EMAIL.test(email)) fail('"passenger.email" no es un correo válido.');

  if (!isObject(payment)) return fail('"payment" es obligatorio.');
  const cardHolder = requiredString(payment.cardHolder, 'payment.cardHolder', 3, 100);
  const cardNumber = requiredString(payment.cardNumber, 'payment.cardNumber', 13, 23);
  // Se admiten espacios o guiones de formato ("4242 4242 4242 4242").
  if (!/^[\d -]+$/.test(cardNumber)) fail('"payment.cardNumber" solo puede contener dígitos.');
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) fail('"payment.cardNumber" debe tener entre 13 y 19 dígitos.');

  return {
    seatIds: ids as string[],
    passenger: { fullName, email },
    payment: { cardHolder, cardNumber: digits },
  };
}
