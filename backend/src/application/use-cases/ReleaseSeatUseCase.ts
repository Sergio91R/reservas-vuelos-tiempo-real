import { FlightRepository } from '../ports/FlightRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { SeatSnapshot } from '../../domain/Seat';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';
import { publishAvailabilityChange } from '../services/publishAvailabilityChange';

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

    const soldOutBefore = flight.isSoldOut;
    const { seat, released } = flight.releaseSeat(input.seatId, input.clientId);
    const snapshot = seat.toSnapshot();
    // Nada cambió (el asiento estaba libre o ya comprado): responder sin
    // notificar, para no enviar un `seat.released` falso a todos.
    if (!released) return snapshot;

    this.flightRepository.save(flight);
    this.eventPublisher.publishSeatReleased(flight.id, snapshot);
    // Ej: el vuelo estaba agotado y este asiento lo vuelve a abrir.
    publishAvailabilityChange(this.eventPublisher, flight, soldOutBefore);
    return snapshot;
  }
}
