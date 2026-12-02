import { ReservationSnapshot } from '../../domain/Reservation';
import { FlightSnapshot } from '../../domain/Flight';
import type { ConfirmReservationRequestDto, ReservationDto } from '@shared/contracts';
import { ConfirmReservationInput } from '../use-cases/ConfirmReservationUseCase';

export const ReservationMapper = {
  /**
   * Request HTTP -> input del caso de uso. El número de tarjeta completo
   * (ficticio) no pasa de aquí: el dominio solo recibe los últimos 4.
   */
  toConfirmInput(flightId: string, clientId: string, dto: ConfirmReservationRequestDto): ConfirmReservationInput {
    const digits = dto.payment.cardNumber.replace(/\D/g, '');
    return {
      flightId,
      clientId,
      seatIds: dto.seatIds,
      passenger: { fullName: dto.passenger.fullName.trim(), email: dto.passenger.email.trim() },
      payment: { cardHolder: dto.payment.cardHolder.trim(), cardNumberLast4: digits.slice(-4) },
    };
  },

  /** Necesita el vuelo para traducir seatIds a números de asiento legibles en el boleto. */
  toDto(reservation: ReservationSnapshot, flight: FlightSnapshot): ReservationDto {
    const seatNumberById = new Map(flight.seats.map((s) => [s.id, s.seatNumber]));
    return {
      reservationCode: reservation.reservationCode,
      flightId: reservation.flightId,
      seats: reservation.seatIds.map((id) => ({ id, seatNumber: seatNumberById.get(id) ?? id })),
      passenger: reservation.passenger,
      cardNumberLast4: reservation.payment.cardNumberLast4,
      createdAt: reservation.createdAt,
    };
  },
};
