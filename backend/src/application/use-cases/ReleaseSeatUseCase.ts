import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { SeatSnapshot } from '../../domain/Seat';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';

export interface ReleaseSeatInput {
  flightId: string;
  seatId: string;
  clientId: string;
}

/**
 * Liberación manual: el usuario deselecciona el asiento antes de confirmar
 * (ej. cambia de opinión mientras completa sus datos de pago).
 */
export class ReleaseSeatUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
  ) {}

  execute(input: ReleaseSeatInput): SeatSnapshot {
    const flight = this.flightRepository.findById(input.flightId);
    if (!flight) throw new FlightNotFoundError(input.flightId);

    const statusBefore = flight.status;
    const seat = flight.releaseSeat(input.seatId, input.clientId);
    this.flightRepository.save(flight);

    const snapshot = seat.toSnapshot();
    this.eventPublisher.publishSeatReleased(flight.id, snapshot);
    this.eventPublisher.publishOccupancyUpdated(flight.id, flight.getOccupancyMetrics());
    // Ej: el vuelo estaba SOLD_OUT y este asiento lo vuelve a abrir.
    if (flight.status !== statusBefore) {
      this.eventPublisher.publishFlightStatusChanged(flight.toSnapshot());
    }
    return snapshot;
  }
}
