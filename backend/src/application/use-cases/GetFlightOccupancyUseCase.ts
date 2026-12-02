import { FlightRepository } from '../ports/FlightRepository';
import { OccupancyMetrics } from '../../domain/Flight';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';

/** Historia 4: métricas en tiempo real de ocupación (disponibles/bloqueados/ocupados). */
export class GetFlightOccupancyUseCase {
  constructor(private readonly flightRepository: FlightRepository) {}

  execute(flightId: string): OccupancyMetrics {
    const flight = this.flightRepository.findById(flightId);
    if (!flight) throw new FlightNotFoundError(flightId);
    return flight.getOccupancyMetrics();
  }
}
