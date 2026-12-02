import { FlightRepository } from '../ports/FlightRepository';
import { ReservationRepository } from '../ports/ReservationRepository';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';
import { IdGenerator } from '../ports/IdGenerator';
import { Reservation, ReservationSnapshot, PassengerInfo, FakePaymentInfo } from '../../domain/Reservation';
import { FlightNotFoundError } from '../../shared/errors/FlightErrors';
import { SeatNotAvailableError } from '../../shared/errors/SeatErrors';
import { NoSeatsSelectedError } from '../../shared/errors/ReservationErrors';
import { publishAvailabilityChange } from '../services/publishAvailabilityChange';

export interface ConfirmReservationInput {
  flightId: string;
  seatIds: string[];
  clientId: string;
  passenger: PassengerInfo;
  payment: FakePaymentInfo;
}

/**
 * Historia 3: confirma la compra y emite el evento global que deja el
 * asiento como RESERVED de forma permanente para todos los clientes.
 *
 * Concurrencia: se valida PRIMERO que todos los asientos sigan bloqueados
 * por este mismo `clientId` (nadie los mutó entretanto) y solo si todos
 * pasan la validación se confirma cada uno. Como todo ocurre de forma
 * síncrona sobre el mismo aggregate `Flight` en memoria, no hay forma de
 * que otra petición se intercale entre la validación y el commit.
 */
export class ConfirmReservationUseCase {
  constructor(
    private readonly flightRepository: FlightRepository,
    private readonly reservationRepository: ReservationRepository,
    private readonly eventPublisher: RealtimeEventPublisher,
    private readonly idGenerator: IdGenerator,
  ) {}

  execute(input: ConfirmReservationInput): ReservationSnapshot {
    // Sin duplicados: un asiento repetido pasaría la validación dos veces y
    // fallaría a mitad del commit, rompiendo el "todo o nada". El caso de uso
    // se protege solo, sin depender de la validación HTTP.
    const seatIds = [...new Set(input.seatIds)];
    if (seatIds.length === 0) {
      throw new NoSeatsSelectedError();
    }

    const flight = this.flightRepository.findById(input.flightId);
    if (!flight) throw new FlightNotFoundError(input.flightId);

    // Fase de validación (ninguna mutación todavía).
    // Si el vuelo se canceló mientras el usuario pagaba, se rechaza aquí,
    // antes de tocar cualquier asiento (todo o nada).
    flight.assertBookable();
    for (const seatId of seatIds) {
      const seat = flight.getSeat(seatId);
      if (seat.status !== 'LOCKED' || seat.lockedBy !== input.clientId) {
        throw new SeatNotAvailableError(seat.seatNumber);
      }
    }

    // Fase de commit: ya sabemos que todos son válidos.
    const soldOutBefore = flight.isSoldOut;
    for (const seatId of seatIds) {
      flight.confirmSeat(seatId, input.clientId);
    }
    this.flightRepository.save(flight);

    const reservation = new Reservation({
      id: this.idGenerator.generateId(),
      reservationCode: this.idGenerator.generateReservationCode(),
      flightId: flight.id,
      seatIds,
      passenger: input.passenger,
      payment: input.payment,
    });
    this.reservationRepository.save(reservation);

    for (const seatId of seatIds) {
      this.eventPublisher.publishSeatReserved(flight.id, flight.getSeat(seatId).toSnapshot());
    }
    publishAvailabilityChange(this.eventPublisher, flight, soldOutBefore);

    return reservation.toSnapshot();
  }
}
