import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { FlightSnapshot, FlightStatus } from '../../domain/Flight';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';

export interface UpdateFlightStatusInput {
  flightId: string;
  status: FlightStatus;
}

/**
 * Permite simular eventos operacionales (retraso, cancelación) para
 * demostrar la regla de la Historia 1: la lista de resultados debe
 * reflejar el cambio sin recargar la página. Pensado para un endpoint de
 * "administrador" o para un script de demo.
 */
export class UpdateFlightStatusUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
  ) {}

  execute(input: UpdateFlightStatusInput): FlightSnapshot {
    const flight = this.flightRepository.findById(input.flightId);
    if (!flight) throw new FlightNotFoundError(input.flightId);

    flight.changeStatus(input.status);
    this.flightRepository.save(flight);

    const snapshot = flight.toSnapshot();
    this.eventPublisher.publishFlightStatusChanged(snapshot);
    return snapshot;
  }
}
