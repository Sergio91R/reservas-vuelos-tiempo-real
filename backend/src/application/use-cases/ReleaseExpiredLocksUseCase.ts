import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';

/**
 * Se ejecuta periódicamente (ver infrastructure/scheduler, cada
 * DEFAULT_LOCK_SWEEP_INTERVAL_MS) sobre todos los vuelos activos. Libera los
 * asientos cuyo bloqueo venció sin que nadie confirmara la reserva, y emite
 * el mismo evento `seat.released` que usaría una liberación manual, para
 * que el frontend no tenga que distinguir el motivo.
 */
export class ReleaseExpiredLocksUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
  ) {}

  execute(): void {
    for (const flight of this.flightRepository.findAll()) {
      const soldOutBefore = flight.isSoldOut;
      const releasedSeats = flight.sweepExpiredLocks();
      if (releasedSeats.length === 0) continue;

      this.flightRepository.save(flight);
      for (const seat of releasedSeats) {
        this.eventPublisher.publishSeatReleased(flight.id, seat);
      }
      this.eventPublisher.publishOccupancyUpdated(flight.id, flight.getOccupancyMetrics());
      // Ej: un vuelo agotado cuyos locks vencieron vuelve a tener cupo.
      if (flight.isSoldOut !== soldOutBefore) {
        this.eventPublisher.publishFlightStatusChanged(flight.toSnapshot());
      }
    }
  }
}
