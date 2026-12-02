import { Reservation } from '../../domain/Reservation';

export interface ReservationRepository {
  save(reservation: Reservation): void;
  findByCode(reservationCode: string): Reservation | undefined;
  findByFlightId(flightId: string): Reservation[];
}
