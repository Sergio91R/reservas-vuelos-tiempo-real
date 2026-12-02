import { DomainError } from './DomainError';

export class FlightNotFoundError extends DomainError {
  readonly code = 'FLIGHT_NOT_FOUND';
  constructor(flightId: string) {
    super(`Vuelo ${flightId} no encontrado.`);
  }
}

/** El vuelo no admite reservas (ej. fue cancelado). */
export class FlightNotBookableError extends DomainError {
  readonly code = 'FLIGHT_NOT_BOOKABLE';
  constructor(flightNumber: string) {
    super(`El vuelo ${flightNumber} fue cancelado y no admite reservas.`);
  }
}
