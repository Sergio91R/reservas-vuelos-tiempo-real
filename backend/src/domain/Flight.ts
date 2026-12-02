import { Seat, SeatSnapshot } from './Seat';
import { SeatNotFoundError } from '../shared/errors/SeatErrors';
import { FlightNotBookableError } from '../shared/errors/FlightErrors';

export type FlightStatus = 'SCHEDULED' | 'DELAYED' | 'CANCELLED' | 'SOLD_OUT';

export interface FlightProps {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: Date;
  arrivalTime: Date;
  price: number;
  status?: FlightStatus;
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
  departureTime: string;
  arrivalTime: string;
  price: number;
  status: FlightStatus;
  seats: SeatSnapshot[];
  occupancy: OccupancyMetrics;
}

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
  readonly departureTime: Date;
  readonly arrivalTime: Date;
  readonly price: number;
  private _status: FlightStatus;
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
    this.seatsById = new Map(props.seats.map((seat) => [seat.id, seat]));
  }

  get status(): FlightStatus {
    return this._status;
  }

  get seats(): Seat[] {
    return Array.from(this.seatsById.values());
  }

  getSeat(seatId: string): Seat {
    const seat = this.seatsById.get(seatId);
    if (!seat) throw new SeatNotFoundError(seatId);
    return seat;
  }

  /** Un vuelo cancelado no admite nuevos bloqueos ni confirmaciones. */
  assertBookable(): void {
    if (this._status === 'CANCELLED') throw new FlightNotBookableError(this.flightNumber);
  }

  lockSeat(seatId: string, ownerId: string, durationMs: number): Seat {
    this.assertBookable();
    const seat = this.getSeat(seatId);
    seat.lock(ownerId, durationMs);
    this.recomputeSoldOut();
    return seat;
  }

  releaseSeat(seatId: string, ownerId: string): Seat {
    const seat = this.getSeat(seatId);
    seat.release(ownerId);
    this.recomputeSoldOut();
    return seat;
  }

  confirmSeat(seatId: string, ownerId: string): Seat {
    this.assertBookable();
    const seat = this.getSeat(seatId);
    seat.confirmReservation(ownerId);
    this.recomputeSoldOut();
    return seat;
  }

  /** Cambia el estado operacional del vuelo (retraso, cancelación, etc.). */
  changeStatus(status: FlightStatus): void {
    this._status = status;
  }

  /**
   * SOLD_OUT se deriva: si no hay ni un asiento AVAILABLE, el vuelo está
   * agotado (los LOCKED cuentan como no disponibles: alguien está pagando).
   * Los casos de uso comparan `status` antes/después de mutar para saber si
   * deben emitir `flight.statusChanged` (en ambos sentidos: hacia SOLD_OUT
   * y de vuelta a SCHEDULED cuando se libera un asiento).
   */
  private recomputeSoldOut(): void {
    if (this._status === 'CANCELLED' || this._status === 'DELAYED') return;
    const anyAvailable = this.seats.some((seat) => seat.isAvailable());
    this._status = anyAvailable ? 'SCHEDULED' : 'SOLD_OUT';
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
      departureTime: this.departureTime.toISOString(),
      arrivalTime: this.arrivalTime.toISOString(),
      price: this.price,
      status: this._status,
      seats: this.seats.map((s) => s.toSnapshot()),
      occupancy: this.getOccupancyMetrics(),
    };
  }
}
