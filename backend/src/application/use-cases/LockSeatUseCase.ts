import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { SeatSnapshot } from '../../domain/Seat';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';
import { DEFAULT_SEAT_LOCK_DURATION_MS } from '../../shared/constants';
import { publishAvailabilityChange } from '../services/publishAvailabilityChange';

export interface LockSeatInput {
  flightId: string;
  seatId: string;
  /** Identificador estable del cliente (no el socket.id, ver docs/architecture.md). */
  clientId: string;
}

/**
 * Historia 2: al seleccionar un asiento disponible, se bloquea temporalmente
 * y se notifica a todos los demás clientes conectados a ese vuelo.
 */
export class LockSeatUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
    private readonly lockDurationMs: number = DEFAULT_SEAT_LOCK_DURATION_MS,
  ) {}

  execute(input: LockSeatInput): SeatSnapshot {
    const flight = this.flightRepository.findById(input.flightId);
    if (!flight) throw new FlightNotFoundError(input.flightId);

    const soldOutBefore = flight.isSoldOut;
    const seat = flight.lockSeat(input.seatId, input.clientId, this.lockDurationMs);
    this.flightRepository.save(flight);

    const snapshot = seat.toSnapshot();
    this.eventPublisher.publishSeatLocked(flight.id, snapshot);
    // Ej: se bloqueó el último asiento libre y el vuelo queda agotado.
    publishAvailabilityChange(this.eventPublisher, flight, soldOutBefore);
    return snapshot;
  }
}
