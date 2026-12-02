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
 *
 * Distinguimos dos cosas:
 *  - Estado EFECTIVO (getters `status`, `lockedBy`, `lockExpiresAt`): un
 *    lock vencido se VE como AVAILABLE, de inmediato y sin esperar a nadie.
 *    Leer nunca muta el asiento.
 *  - Estado ALMACENADO (`_status`...): solo cambia por una acción explícita
 *    (lock/release/confirm) o por el barrido `releaseIfExpired()`.
 *
 * ¿Por qué no liberar "perezosamente" al leer? Porque esa liberación sería
 * silenciosa: el barrido periódico ya no detectaría el cambio y nunca
 * emitiría `seat.released`, dejando a los demás clientes viendo el asiento
 * bloqueado. Con esta separación, el barrido es el ÚNICO que libera locks
 * vencidos, y por lo tanto siempre notifica.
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

  /** Lock almacenado cuyo tiempo ya pasó (pendiente de que el barrido lo libere). */
  private isLockExpired(now: number = Date.now()): boolean {
    return this._status === 'LOCKED' && this._lockExpiresAt !== null && this._lockExpiresAt.getTime() <= now;
  }

  get status(): SeatStatus {
    return this.isLockExpired() ? 'AVAILABLE' : this._status;
  }

  get lockedBy(): string | null {
    return this.isLockExpired() ? null : this._lockedBy;
  }

  get lockExpiresAt(): Date | null {
    return this.isLockExpired() ? null : this._lockExpiresAt;
  }

  isAvailable(): boolean {
    return this.status === 'AVAILABLE';
  }

  /**
   * Bloquea el asiento para `ownerId` (clientId) durante `durationMs`.
   * - Re-entrante: si el mismo owner ya lo tenía, renueva el tiempo.
   * - Si el lock de otro cliente ya venció (aunque el barrido aún no pase),
   *   el asiento está efectivamente libre y se puede tomar. El evento
   *   `seat.locked` resultante ya actualiza a todos los clientes.
   */
  lock(ownerId: string, durationMs: number): void {
    const current = this.status;
    if (current === 'RESERVED') {
      throw new SeatNotAvailableError(this.seatNumber);
    }
    if (current === 'LOCKED' && this._lockedBy !== ownerId) {
      throw new SeatNotAvailableError(this.seatNumber);
    }
    this.setLocked(ownerId, new Date(Date.now() + durationMs));
  }

  /**
   * Liberación manual. Valida que `ownerId` sea el dueño de un lock VIGENTE.
   * Si el lock ya venció, se limpia sin validar dueño (el asiento ya era
   * libre de hecho; liberarlo solo sincroniza el estado almacenado).
   *
   * Retorna si hubo un cambio real. Liberar un asiento que no estaba
   * bloqueado (disponible o ya comprado) es un no-op idempotente, y quien
   * llama NO debe notificar `seat.released` en ese caso.
   */
  release(ownerId: string): boolean {
    if (this._status !== 'LOCKED') return false;
    if (!this.isLockExpired() && this._lockedBy !== ownerId) {
      throw new InvalidLockOwnerError(this.seatNumber);
    }
    this.setAvailable();
    return true;
  }

  /** Confirma la reserva: solo quien tiene el lock VIGENTE puede confirmar. */
  confirmReservation(ownerId: string): void {
    if (this.status !== 'LOCKED' || this.lockedBy !== ownerId) {
      throw new SeatNotAvailableError(this.seatNumber);
    }
    this._status = 'RESERVED';
    this._lockedBy = null;
    this._lockExpiresAt = null;
  }

  /**
   * Usado SOLO por el barrido periódico. Si el lock almacenado venció, lo
   * libera y retorna el snapshot para que se emita `seat.released`. Si no
   * había nada que liberar, retorna null (evita emitir eventos de más).
   */
  releaseIfExpired(): SeatSnapshot | null {
    if (!this.isLockExpired()) return null;
    this.setAvailable();
    return this.toSnapshot();
  }

  /**
   * Usado cuando el vuelo se cancela o sale: libera el bloqueo sin importar
   * quién lo tenga ni si venció. Retorna el snapshot si había algo que
   * liberar (para notificar `seat.released`), o null.
   */
  forceReleaseLock(): SeatSnapshot | null {
    if (this._status !== 'LOCKED') return null;
    this.setAvailable();
    return this.toSnapshot();
  }

  toSnapshot(): SeatSnapshot {
    const lockExpiresAt = this.lockExpiresAt;
    return {
      id: this.id,
      flightId: this.flightId,
      seatNumber: this.seatNumber,
      cabinClass: this.cabinClass,
      status: this.status,
      lockedBy: this.lockedBy,
      lockExpiresAt: lockExpiresAt ? lockExpiresAt.toISOString() : null,
    };
  }

  private setLocked(ownerId: string, expiresAt: Date): void {
    this._status = 'LOCKED';
    this._lockedBy = ownerId;
    this._lockExpiresAt = expiresAt;
  }

  private setAvailable(): void {
    this._status = 'AVAILABLE';
    this._lockedBy = null;
    this._lockExpiresAt = null;
  }
}
