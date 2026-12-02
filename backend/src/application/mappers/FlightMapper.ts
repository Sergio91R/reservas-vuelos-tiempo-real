import { FlightSnapshot, OccupancyMetrics } from '../../domain/Flight';
import type { FlightDetailDto, FlightSummaryDto, OccupancyDto } from '@shared/contracts';
import { SeatMapper } from './SeatMapper';

export const FlightMapper = {
  toOccupancyDto(metrics: OccupancyMetrics): OccupancyDto {
    return { ...metrics };
  },

  toSummaryDto(snapshot: FlightSnapshot): FlightSummaryDto {
    return {
      id: snapshot.id,
      flightNumber: snapshot.flightNumber,
      origin: snapshot.origin,
      destination: snapshot.destination,
      scheduledDepartureTime: snapshot.scheduledDepartureTime,
      departureTime: snapshot.departureTime,
      arrivalTime: snapshot.arrivalTime,
      delayMinutes: snapshot.delayMinutes,
      price: snapshot.price,
      status: snapshot.status,
      cancellationReason: snapshot.cancellationReason,
      soldOut: snapshot.soldOut,
      departed: snapshot.departed,
      occupancy: FlightMapper.toOccupancyDto(snapshot.occupancy),
    };
  },

  /**
   * `viewerClientId` es quien pide el detalle: se usa solo para calcular
   * myLockedSeatIds; nunca se devuelve el dueño de los locks ajenos.
   */
  toDetailDto(snapshot: FlightSnapshot, viewerClientId?: string): FlightDetailDto {
    const seats = [...snapshot.seats].sort((a, b) =>
      a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }),
    );
    return {
      ...FlightMapper.toSummaryDto(snapshot),
      seats: seats.map(SeatMapper.toDto),
      myLockedSeatIds: viewerClientId
        ? seats.filter((s) => s.status === 'LOCKED' && s.lockedBy === viewerClientId).map((s) => s.id)
        : [],
      serverNow: new Date().toISOString(),
    };
  },
};
