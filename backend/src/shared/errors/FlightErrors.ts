import { DomainError } from './DomainError';

export class FlightNotFoundError extends DomainError {
  readonly code = 'FLIGHT_NOT_FOUND';
  constructor(flightId: string) {
    super(`Vuelo ${flightId} no encontrado.`);
  }
}
