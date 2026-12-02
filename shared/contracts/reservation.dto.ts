import type { SeatDto } from './seat.dto';

/**
 * POST   /api/flights/:flightId/seats/:seatId/lock
 * DELETE /api/flights/:flightId/seats/:seatId/lock
 * No llevan body: el clientId viaja en el header X-Client-Id.
 */
export interface SeatLockResponseDto {
  seat: SeatDto;
  /**
   * Hora del servidor (ISO) al responder. La cuenta regresiva se calcula
   * como `seat.lockExpiresAt - serverNow`, ambos del servidor: el reloj del
   * navegador (que puede estar adelantado o atrasado) no decide cuándo vence.
   */
  serverNow: string;
}

export interface PassengerDto {
  fullName: string;
  email: string;
}

/** POST /api/flights/:flightId/reservations */
export interface ConfirmReservationRequestDto {
  seatIds: string[];
  passenger: PassengerDto;
  payment: {
    cardHolder: string;
    /** Número ficticio; el backend solo conserva los últimos 4 dígitos. */
    cardNumber: string;
  };
}

/** Respuesta de la confirmación: el "boleto" (Historia 3). */
export interface ReservationDto {
  reservationCode: string;
  flightId: string;
  seats: { id: string; seatNumber: string }[];
  passenger: PassengerDto;
  cardNumberLast4: string;
  createdAt: string;
}
