import { DomainError } from './DomainError';

export class FlightNotFoundError extends DomainError {
  readonly code = 'FLIGHT_NOT_FOUND';
  constructor(flightId: string) {
    super(`Vuelo ${flightId} no encontrado.`);
  }
}

/** El vuelo fue cancelado: no admite reservas ni más cambios de estado. */
export class FlightNotBookableError extends DomainError {
  readonly code = 'FLIGHT_NOT_BOOKABLE';
  constructor(flightNumber: string) {
    super(`El vuelo ${flightNumber} fue cancelado y no admite reservas.`);
  }
}

/** El vuelo ya salió (según su hora estimada, que incluye el retraso). */
export class FlightDepartedError extends DomainError {
  readonly code = 'FLIGHT_DEPARTED';
  constructor(flightNumber: string) {
    super(`El vuelo ${flightNumber} ya salió y no admite reservas ni cambios.`);
  }
}

/** Cambio de estado no permitido (ej. reprogramar un vuelo cancelado). */
export class InvalidFlightStatusChangeError extends DomainError {
  readonly code = 'INVALID_STATUS_CHANGE';
  constructor(message: string) {
    super(message);
  }
}
