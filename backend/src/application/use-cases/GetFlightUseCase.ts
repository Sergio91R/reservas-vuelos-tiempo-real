import { FlightRepository } from '../ports/FlightRepository';
import { FlightSnapshot } from '../../domain/Flight';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';

/** Obtiene el detalle de un vuelo (usado para pintar el mapa de asientos). */
export class GetFlightUseCase {
  constructor(private readonly flightRepository: FlightRepository) {}

  execute(flightId: string): FlightSnapshot {
    const flight = this.flightRepository.findById(flightId);
    if (!flight) throw new FlightNotFoundError(flightId);
    return flight.toSnapshot();
  }
}
