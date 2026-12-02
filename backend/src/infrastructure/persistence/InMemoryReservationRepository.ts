import { Reservation } from '../../domain/Reservation';
import { ReservationRepository } from '../../application/ports/ReservationRepository';

/**
 * Implementación en memoria del puerto ReservationRepository.
 * Indexa por código de reserva (búsqueda O(1) del boleto) y mantiene un
 * índice secundario por vuelo.
 */
export class InMemoryReservationRepository implements ReservationRepository {
  private readonly byCode = new Map<string, Reservation>();
  private readonly codesByFlight = new Map<string, string[]>();

  save(reservation: Reservation): void {
    const isNew = !this.byCode.has(reservation.reservationCode);
    this.byCode.set(reservation.reservationCode, reservation);

    if (isNew) {
      const codes = this.codesByFlight.get(reservation.flightId) ?? [];
      codes.push(reservation.reservationCode);
      this.codesByFlight.set(reservation.flightId, codes);
    }
  }

  findByCode(reservationCode: string): Reservation | undefined {
    return this.byCode.get(reservationCode.trim().toUpperCase());
  }

  findByFlightId(flightId: string): Reservation[] {
    const codes = this.codesByFlight.get(flightId) ?? [];
    return codes.map((code) => this.byCode.get(code)!);
  }
}
