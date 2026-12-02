import { DomainError } from './DomainError';

export class NoSeatsSelectedError extends DomainError {
  readonly code = 'NO_SEATS_SELECTED';
  constructor() {
    super('Debes seleccionar al menos un asiento para confirmar la reserva.');
  }
}

export class ReservationNotFoundError extends DomainError {
  readonly code = 'RESERVATION_NOT_FOUND';
  constructor(code: string) {
    super(`Reserva con código ${code} no encontrada.`);
  }
}
