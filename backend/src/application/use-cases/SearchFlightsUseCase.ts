import { FlightRepository, FlightSearchCriteria } from '../ports/FlightRepository';
import { FlightSnapshot } from '../../domain/Flight';

/** Historia 1: búsqueda y filtro de vuelos por origen, destino y fecha. */
export class SearchFlightsUseCase {
  constructor(private readonly flightRepository: FlightRepository) {}

  execute(criteria: FlightSearchCriteria): FlightSnapshot[] {
    return this.flightRepository.search(criteria).map((flight) => flight.toSnapshot());
  }
}
