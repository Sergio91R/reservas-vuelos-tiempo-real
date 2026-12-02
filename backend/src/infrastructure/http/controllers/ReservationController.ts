import { RequestHandler } from 'express';
import {
  ConfirmReservationUseCase,
  GetFlightUseCase,
  LockSeatUseCase,
  ReleaseSeatUseCase,
} from '../../../application/use-cases';
import { ReservationMapper, SeatMapper } from '../../../application/mappers';
import type { ReservationDto, SeatLockResponseDto } from '@shared/contracts';
import { requireClientId } from '../clientId';
import { parseConfirmReservation } from '../validation';

type SeatParams = { flightId: string; seatId: string };
type FlightParams = { flightId: string };

export class ReservationController {
  constructor(
    private readonly lockSeat: LockSeatUseCase,
    private readonly releaseSeat: ReleaseSeatUseCase,
    private readonly confirmReservation: ConfirmReservationUseCase,
    private readonly getFlight: GetFlightUseCase,
  ) {}

  /** POST /api/flights/:flightId/seats/:seatId/lock */
  lock: RequestHandler<SeatParams, SeatLockResponseDto> = (req, res) => {
    const clientId = requireClientId(req);
    const seat = this.lockSeat.execute({ ...req.params, clientId });
    res.json({ seat: SeatMapper.toDto(seat), serverNow: new Date().toISOString() });
  };

  /** DELETE /api/flights/:flightId/seats/:seatId/lock */
  release: RequestHandler<SeatParams, SeatLockResponseDto> = (req, res) => {
    const clientId = requireClientId(req);
    const seat = this.releaseSeat.execute({ ...req.params, clientId });
    res.json({ seat: SeatMapper.toDto(seat), serverNow: new Date().toISOString() });
  };

  /** POST /api/flights/:flightId/reservations  -> 201 con el boleto */
  confirm: RequestHandler<FlightParams, ReservationDto> = (req, res) => {
    const clientId = requireClientId(req);
    const dto = parseConfirmReservation(req.body);
    const reservation = this.confirmReservation.execute(
      ReservationMapper.toConfirmInput(req.params.flightId, clientId, dto),
    );
    // El vuelo se lee DESPUÉS de confirmar, solo para traducir seatIds a
    // números de asiento legibles ("12A") en el boleto.
    const flight = this.getFlight.execute(req.params.flightId);
    res.status(201).json(ReservationMapper.toDto(reservation, flight));
  };
}
