import { SeatSnapshot } from '../../domain/Seat';
import { SeatDto } from '../../shared/contracts';

/** "12A" -> { row: 12, column: "A" }. */
function splitSeatNumber(seatNumber: string): { row: number; column: string } {
  const match = /^(\d+)([A-Z]+)$/i.exec(seatNumber);
  if (!match) return { row: 0, column: seatNumber };
  return { row: Number(match[1]), column: match[2].toUpperCase() };
}

export const SeatMapper = {
  toDto(snapshot: SeatSnapshot): SeatDto {
    return {
      id: snapshot.id,
      seatNumber: snapshot.seatNumber,
      ...splitSeatNumber(snapshot.seatNumber),
      cabinClass: snapshot.cabinClass,
      status: snapshot.status,
      lockExpiresAt: snapshot.lockExpiresAt,
      // lockedBy se omite a propósito (ver SeatDto).
    };
  },
};
