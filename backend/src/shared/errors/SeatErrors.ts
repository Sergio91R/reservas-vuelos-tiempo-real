import { DomainError } from './DomainError';

/** El asiento está RESERVED, o LOCKED por otro cliente. */
export class SeatNotAvailableError extends DomainError {
  readonly code = 'SEAT_NOT_AVAILABLE';
  constructor(seatNumber: string) {
    super(`El asiento ${seatNumber} no está disponible.`);
  }
}

/** Se intenta liberar/confirmar un asiento que no pertenece al dueño del lock. */
export class InvalidLockOwnerError extends DomainError {
  readonly code = 'INVALID_LOCK_OWNER';
  constructor(seatNumber: string) {
    super(`No tienes un bloqueo activo sobre el asiento ${seatNumber}.`);
  }
}

export class SeatNotFoundError extends DomainError {
  readonly code = 'SEAT_NOT_FOUND';
  constructor(seatId: string) {
    super(`Asiento ${seatId} no encontrado.`);
  }
}
