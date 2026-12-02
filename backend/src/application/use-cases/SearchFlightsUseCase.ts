import { FlightRepository, FlightSearchCriteria } from '../ports/FlightRepository';
import { FlightSnapshot } from '../../domain/Flight';

/**
 * Historia 1: búsqueda y filtro de vuelos por origen, destino y fecha.
 * Los vuelos que ya salieron no se ofrecen (tampoco en el dashboard, que
 * usa este mismo caso de uso).
 */
export class SearchFlightsUseCase {
  constructor(private readonly flightRepository: FlightRepository) {}

  execute(criteria: FlightSearchCriteria): FlightSnapshot[] {
    const now = Date.now();
    return this.flightRepository
      .search(criteria)
      .filter((flight) => !flight.hasDeparted(now))
      .map((flight) => flight.toSnapshot());
  }
}
