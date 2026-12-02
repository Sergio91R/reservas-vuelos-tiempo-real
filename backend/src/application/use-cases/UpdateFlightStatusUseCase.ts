import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { FlightSnapshot } from '../../domain/Flight';
import { SeatSnapshot } from '../../domain/Seat';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';
import { publishReleasedSeats } from '../services/publishReleasedSeats';

export type FlightStatusChange =
  | { status: 'SCHEDULED' }
  | { status: 'DELAYED'; delayMinutes: number }
  | { status: 'CANCELLED'; reason?: string | null };

export type UpdateFlightStatusInput = { flightId: string } & FlightStatusChange;

/**
 * La aerolínea (el administrador desde el dashboard) cambia el estado
 * operacional de un vuelo. Regla de la Historia 1: la lista de resultados
 * refleja el cambio sin recargar la página.
 *
 * - Retraso: mueve las horas estimadas; todos ven la nueva hora.
 * - Cancelación: definitiva. Los asientos que alguien estaba comprando se
 *   liberan en la misma operación (nadie podría pagarlos).
 */
export class UpdateFlightStatusUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
  ) {}

  execute(input: UpdateFlightStatusInput): FlightSnapshot {
    const flight = this.flightRepository.findById(input.flightId);
    if (!flight) throw new FlightNotFoundError(input.flightId);

    let releasedSeats: SeatSnapshot[] = [];
    switch (input.status) {
      case 'SCHEDULED':
        flight.markOnTime();
        break;
      case 'DELAYED':
        flight.delay(input.delayMinutes);
        break;
      case 'CANCELLED':
        releasedSeats = flight.cancel(input.reason ?? null);
        break;
    }
    this.flightRepository.save(flight);

    // Primero el cambio de estado: así, cuando lleguen los seat.released de
    // una cancelación, los clientes ya saben que el vuelo fue cancelado y no
    // anuncian esos asientos como "disponibles".
    const snapshot = flight.toSnapshot();
    this.eventPublisher.publishFlightStatusChanged(snapshot);
    publishReleasedSeats(this.eventPublisher, flight, releasedSeats);
    return snapshot;
  }
}
