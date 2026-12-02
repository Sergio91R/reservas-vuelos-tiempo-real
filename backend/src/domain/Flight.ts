import { Seat, SeatSnapshot } from './Seat';
import { SeatNotFoundError } from '../shared/errors/SeatErrors';
import {
  FlightDepartedError,
  FlightNotBookableError,
  InvalidFlightStatusChangeError,
} from '../shared/errors/FlightErrors';

/**
 * Estado OPERACIONAL del vuelo (lo decide la aerolínea). "Agotado" NO es un
 * estado operacional sino una propiedad derivada de los asientos
 * (`isSoldOut`): así un vuelo puede estar a la vez DELAYED y agotado.
 *
 * Que el vuelo ya salió tampoco es un estado que se asigne: se deriva de la
 * hora estimada de salida (`hasDeparted`). Un vuelo que salió deja de
 * ofrecerse y no admite reservas.
 */
export type FlightStatus = 'SCHEDULED' | 'DELAYED' | 'CANCELLED';

/** Retraso máximo que se puede asignar: 24 h. Más que eso sería reprogramar el vuelo. */
export const MAX_DELAY_MINUTES = 24 * 60;

export interface FlightProps {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  /** Hora PROGRAMADA de salida; la estimada suma el retraso. */
  departureTime: Date;
  arrivalTime: Date;
  price: number;
  status?: FlightStatus;
  /** Solo si status = DELAYED. */
  delayMinutes?: number;
  seats: Seat[];
}

export interface OccupancyMetrics {
  total: number;
  available: number;
  locked: number;
  reserved: number;
}

export interface FlightSnapshot {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  scheduledDepartureTime: string;
  /** Horas estimadas (programadas + retraso). */
  departureTime: string;
  arrivalTime: string;
  delayMinutes: number;
  price: number;
  status: FlightStatus;
  cancellationReason: string | null;
  soldOut: boolean;
  departed: boolean;
  seats: SeatSnapshot[];
  occupancy: OccupancyMetrics;
}

const MINUTE_MS = 60_000;

/**
 * Aggregate Root del dominio de vuelos. Encapsula la colección de Seats y
 * es el único punto de entrada para mutarlos (lockSeat/releaseSeat/
 * confirmSeat). Esto es lo que nos da consistencia fuerte sin locks
 * distribuidos: el repositorio in-memory guarda una única instancia de
 * Flight por vuelo, y cada caso de uso opera sobre esa misma instancia de
 * forma síncrona.
 */
export class Flight {
  readonly id: string;
  readonly flightNumber: string;
  readonly origin: string;
  readonly destination: string;
  /** Hora programada (la del boleto); se usa para buscar por fecha. */
  readonly departureTime: Date;
  readonly arrivalTime: Date;
  readonly price: number;
  private _status: FlightStatus;
  private _delayMinutes: number;
  private _cancellationReason: string | null = null;
  private _soldOut: boolean;
  /** Ya se procesó la salida (bloqueos liberados y aviso emitido). */
  private _departureClosed = false;
  private readonly seatsById: Map<string, Seat>;

  constructor(props: FlightProps) {
    this.id = props.id;
    this.flightNumber = props.flightNumber;
    this.origin = props.origin;
    this.destination = props.destination;
    this.departureTime = props.departureTime;
    this.arrivalTime = props.arrivalTime;
    this.price = props.price;
    this._status = props.status ?? 'SCHEDULED';
    this._delayMinutes = this._status === 'DELAYED' ? (props.delayMinutes ?? 0) : 0;
    this.seatsById = new Map(props.seats.map((seat) => [seat.id, seat]));
    this._soldOut = this.computeSoldOut();
  }

  get status(): FlightStatus {
    return this._status;
  }

  get delayMinutes(): number {
    return this._delayMinutes;
  }

  get cancellationReason(): string | null {
    return this._cancellationReason;
  }

  get estimatedDepartureTime(): Date {
    return new Date(this.departureTime.getTime() + this._delayMinutes * MINUTE_MS);
  }

  get estimatedArrivalTime(): Date {
    return new Date(this.arrivalTime.getTime() + this._delayMinutes * MINUTE_MS);
  }

  get isSoldOut(): boolean {
    return this._soldOut;
  }

  get seats(): Seat[] {
    return Array.from(this.seatsById.values());
  }

  /** El vuelo ya salió según su hora ESTIMADA (un retraso corre la salida). */
  hasDeparted(now: number = Date.now()): boolean {
    return this.estimatedDepartureTime.getTime() <= now;
  }

  getSeat(seatId: string): Seat {
    const seat = this.seatsById.get(seatId);
    if (!seat) throw new SeatNotFoundError(seatId);
    return seat;
  }

  /** Un vuelo cancelado o que ya salió no admite nuevos bloqueos ni confirmaciones. */
  assertBookable(now: number = Date.now()): void {
    if (this._status === 'CANCELLED') throw new FlightNotBookableError(this.flightNumber);
    if (this.hasDeparted(now)) throw new FlightDepartedError(this.flightNumber);
  }

  lockSeat(seatId: string, ownerId: string, durationMs: number): Seat {
    this.assertBookable();
    const seat = this.getSeat(seatId);
    seat.lock(ownerId, durationMs);
    this.recomputeSoldOut();
    return seat;
  }

  /** `released` indica si el asiento realmente cambió (ver Seat.release). */
  releaseSeat(seatId: string, ownerId: string): { seat: Seat; released: boolean } {
    const seat = this.getSeat(seatId);
    const released = seat.release(ownerId);
    if (released) this.recomputeSoldOut();
    return { seat, released };
  }

  confirmSeat(seatId: string, ownerId: string): Seat {
    this.assertBookable();
    const seat = this.getSeat(seatId);
    seat.confirmReservation(ownerId);
    this.recomputeSoldOut();
    return seat;
  }

  // --- Cambios de estado operacional (los decide la aerolínea) --------------

  /**
   * Retraso TOTAL respecto a la hora programada (no se acumula: retrasar 30
   * y luego 45 deja 45). Mueve las horas estimadas de salida y llegada.
   */
  delay(minutes: number, now: number = Date.now()): void {
    this.assertStatusChangeAllowed(now);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_DELAY_MINUTES) {
      throw new InvalidFlightStatusChangeError(`El retraso debe ser un número entero de minutos entre 1 y ${MAX_DELAY_MINUTES}.`);
    }
    this._status = 'DELAYED';
    this._delayMinutes = minutes;
  }

  /** Vuelve a la hora programada. */
  markOnTime(now: number = Date.now()): void {
    this.assertStatusChangeAllowed(now);
    this._status = 'SCHEDULED';
    this._delayMinutes = 0;
  }

  /**
   * Cancelación DEFINITIVA. Libera en la misma operación los asientos que
   * alguien estaba comprando (nadie podría pagarlos) y retorna sus snapshots
   * para notificar `seat.released`. Las reservas ya pagadas se conservan.
   */
  cancel(reason: string | null = null, now: number = Date.now()): SeatSnapshot[] {
    this.assertStatusChangeAllowed(now);
    this._status = 'CANCELLED';
    this._delayMinutes = 0;
    this._cancellationReason = reason?.trim() || null;
    return this.releaseAllLocks();
  }

  /**
   * Procesa la salida del vuelo una sola vez: libera los bloqueos que
   * quedaban (quien estaba pagando ya no llega a tiempo). Retorna los
   * asientos liberados, o null si el vuelo no ha salido o ya se procesó.
   */
  closeAtDeparture(now: number = Date.now()): SeatSnapshot[] | null {
    if (this._departureClosed || !this.hasDeparted(now)) return null;
    this._departureClosed = true;
    return this.releaseAllLocks();
  }

  private assertStatusChangeAllowed(now: number): void {
    if (this._status === 'CANCELLED') {
      throw new InvalidFlightStatusChangeError(`El vuelo ${this.flightNumber} fue cancelado: la cancelación es definitiva.`);
    }
    if (this.hasDeparted(now)) throw new FlightDepartedError(this.flightNumber);
  }

  private releaseAllLocks(): SeatSnapshot[] {
    const released: SeatSnapshot[] = [];
    for (const seat of this.seats) {
      const snapshot = seat.forceReleaseLock();
      if (snapshot) released.push(snapshot);
    }
    if (released.length > 0) this.recomputeSoldOut();
    return released;
  }

  /** Agotado = ningún asiento AVAILABLE (los LOCKED cuentan: alguien está pagando). */
  private computeSoldOut(): boolean {
    return !this.seats.some((seat) => seat.isAvailable());
  }

  /**
   * `_soldOut` se guarda (no se calcula en cada lectura) y solo se actualiza
   * tras una mutación o un barrido. Así los casos de uso pueden comparar
   * `isSoldOut` antes/después y emitir `flight.statusChanged` exactamente
   * cuando cambia, en ambos sentidos (se agota / vuelve a tener cupo).
   */
  private recomputeSoldOut(): void {
    this._soldOut = this.computeSoldOut();
  }

  /**
   * Recorre todos los asientos liberando los locks vencidos. Retorna los
   * snapshots de los que efectivamente cambiaron, para que el caso de uso
   * que lo invoca (ReleaseExpiredLocksUseCase) notifique por socket solo lo
   * que realmente cambió.
   */
  sweepExpiredLocks(): SeatSnapshot[] {
    const released: SeatSnapshot[] = [];
    for (const seat of this.seats) {
      const snapshot = seat.releaseIfExpired();
      if (snapshot) released.push(snapshot);
    }
    if (released.length > 0) this.recomputeSoldOut();
    return released;
  }

  getOccupancyMetrics(): OccupancyMetrics {
    const seats = this.seats;
    return {
      total: seats.length,
      available: seats.filter((s) => s.status === 'AVAILABLE').length,
      locked: seats.filter((s) => s.status === 'LOCKED').length,
      reserved: seats.filter((s) => s.status === 'RESERVED').length,
    };
  }

  toSnapshot(): FlightSnapshot {
    return {
      id: this.id,
      flightNumber: this.flightNumber,
      origin: this.origin,
      destination: this.destination,
      scheduledDepartureTime: this.departureTime.toISOString(),
      departureTime: this.estimatedDepartureTime.toISOString(),
      arrivalTime: this.estimatedArrivalTime.toISOString(),
      delayMinutes: this._delayMinutes,
      price: this.price,
      status: this._status,
      cancellationReason: this._cancellationReason,
      soldOut: this._soldOut,
      departed: this.hasDeparted(),
      seats: this.seats.map((s) => s.toSnapshot()),
      occupancy: this.getOccupancyMetrics(),
    };
  }
}
