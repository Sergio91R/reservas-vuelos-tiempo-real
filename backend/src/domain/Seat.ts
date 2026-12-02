import { InvalidLockOwnerError, SeatNotAvailableError } from '../shared/errors/SeatErrors';

export type SeatStatus = 'AVAILABLE' | 'LOCKED' | 'RESERVED';
export type CabinClass = 'ECONOMY' | 'BUSINESS';

export interface SeatProps {
  id: string;
  flightId: string;
  /** Ej: "12A" */
  seatNumber: string;
  cabinClass: CabinClass;
  status?: SeatStatus;
  lockedBy?: string | null;
  lockExpiresAt?: Date | null;
}

export interface SeatSnapshot {
  id: string;
  flightId: string;
  seatNumber: string;
  cabinClass: CabinClass;
  status: SeatStatus;
  lockedBy: string | null;
  lockExpiresAt: string | null;
}

/**
 * Entidad Seat. El bloqueo temporal se modela con `lockExpiresAt`.
 * La expiración es "perezosa": no usamos un timer por asiento, sino que
 * cualquier lectura/mutación primero revisa si el lock ya venció y, si es
 * así, libera el asiento antes de continuar. El barrido periódico
 * (ReleaseExpiredLocksUseCase) se encarga de notificar a los clientes
 * cuando esto ocurre sin que nadie esté interactuando con ese asiento.
 */
export class Seat {
  readonly id: string;
  readonly flightId: string;
  readonly seatNumber: string;
  readonly cabinClass: CabinClass;
  private _status: SeatStatus;
  private _lockedBy: string | null;
  private _lockExpiresAt: Date | null;

  constructor(props: SeatProps) {
    this.id = props.id;
    this.flightId = props.flightId;
    this.seatNumber = props.seatNumber;
    this.cabinClass = props.cabinClass;
    this._status = props.status ?? 'AVAILABLE';
    this._lockedBy = props.lockedBy ?? null;
    this._lockExpiresAt = props.lockExpiresAt ?? null;
  }

  get status(): SeatStatus {
    this.releaseIfExpired();
    return this._status;
  }

  get lockedBy(): string | null {
    this.releaseIfExpired();
    return this._lockedBy;
  }

  get lockExpiresAt(): Date | null {
    this.releaseIfExpired();
    return this._lockExpiresAt;
  }

  private releaseIfExpired(): void {
    if (this._status === 'LOCKED' && this._lockExpiresAt && this._lockExpiresAt.getTime() <= Date.now()) {
      this._status = 'AVAILABLE';
      this._lockedBy = null;
      this._lockExpiresAt = null;
    }
  }

  isAvailable(): boolean {
    return this.status === 'AVAILABLE';
  }

  /**
   * Bloquea el asiento para `ownerId` (sessionId del cliente) durante
   * `durationMs`. Es re-entrante: si el mismo owner ya lo tenía bloqueado,
   * renueva el tiempo (útil si el usuario sigue interactuando).
   */
  lock(ownerId: string, durationMs: number): void {
    this.releaseIfExpired();
    if (this._status === 'RESERVED') {
      throw new SeatNotAvailableError(this.seatNumber);
    }
    if (this._status === 'LOCKED' && this._lockedBy !== ownerId) {
      throw new SeatNotAvailableError(this.seatNumber);
    }
    this._status = 'LOCKED';
    this._lockedBy = ownerId;
    this._lockExpiresAt = new Date(Date.now() + durationMs);
  }

  /**
   * Libera el bloqueo. Si se pasa `ownerId`, valida que coincida con quien
   * lo tiene (liberación manual del usuario). Si se omite, es una
   * liberación forzada por el sistema (expiración).
   */
  release(ownerId?: string): void {
    if (this._status !== 'LOCKED') return;
    if (ownerId && this._lockedBy !== ownerId) {
      throw new InvalidLockOwnerError(this.seatNumber);
    }
    this._status = 'AVAILABLE';
    this._lockedBy = null;
    this._lockExpiresAt = null;
  }

  /** Confirma la reserva: solo quien tiene el lock vigente puede confirmar. */
  confirmReservation(ownerId: string): void {
    this.releaseIfExpired();
    if (this._status !== 'LOCKED' || this._lockedBy !== ownerId) {
      throw new SeatNotAvailableError(this.seatNumber);
    }
    this._status = 'RESERVED';
    this._lockedBy = null;
    this._lockExpiresAt = null;
  }

  /**
   * Usado por el barrido periódico de locks vencidos (no por el flujo normal
   * de lectura). Si el lock ya venció, lo libera y retorna el snapshot
   * resultante para que el llamador emita el evento `seat.released`. Si no
   * había nada que liberar, retorna null (evita emitir eventos de más).
   */
  releaseIfExpiredAndNotify(): SeatSnapshot | null {
    const wasLocked = this._status === 'LOCKED';
    this.releaseIfExpired();
    const justExpired = wasLocked && this._status === 'AVAILABLE';
    return justExpired ? this.toSnapshot() : null;
  }

  toSnapshot(): SeatSnapshot {
    this.releaseIfExpired();
    return {
      id: this.id,
      flightId: this.flightId,
      seatNumber: this.seatNumber,
      cabinClass: this.cabinClass,
      status: this._status,
      lockedBy: this._lockedBy,
      lockExpiresAt: this._lockExpiresAt ? this._lockExpiresAt.toISOString() : null,
    };
  }
}
