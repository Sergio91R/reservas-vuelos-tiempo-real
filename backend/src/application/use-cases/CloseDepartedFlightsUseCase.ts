import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { publishReleasedSeats } from '../services/publishReleasedSeats';

/**
 * Se ejecuta periódicamente (junto con el barrido de bloqueos). Cuando un
 * vuelo llega a su hora ESTIMADA de salida:
 *  - deja de ofrecerse: se avisa a todos con `flight.departed` para que la
 *    búsqueda y el dashboard lo retiren sin recargar;
 *  - se liberan los asientos que alguien seguía comprando.
 * Cada vuelo se procesa una sola vez (Flight.closeAtDeparture).
 */
export class CloseDepartedFlightsUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
  ) {}

  execute(now: number = Date.now()): void {
    for (const flight of this.flightRepository.findAll()) {
      const releasedSeats = flight.closeAtDeparture(now);
      if (releasedSeats === null) continue;

      this.flightRepository.save(flight);
      this.eventPublisher.publishFlightDeparted(flight.id);
      publishReleasedSeats(this.eventPublisher, flight, releasedSeats);
    }
  }
}
