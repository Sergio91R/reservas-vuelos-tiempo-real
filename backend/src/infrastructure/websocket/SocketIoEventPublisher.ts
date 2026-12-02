import { Server } from 'socket.io';
import { RealtimeEventPublisher } from '../../application/ports/RealtimeEventPublisher';
import { SeatSnapshot } from '../../domain/Seat';
import { FlightSnapshot, OccupancyMetrics } from '../../domain/Flight';
import { FlightMapper, SeatMapper } from '../../application/mappers';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/contracts';

export type TypedIoServer = Server<ClientToServerEvents, ServerToClientEvents>;

/** Nombre del room de Socket.io de un vuelo. Lo usa también el gateway al hacer join. */
export const flightRoom = (flightId: string): string => `flight:${flightId}`;

/**
 * Adaptador del puerto RealtimeEventPublisher sobre Socket.io.
 *
 * Traduce eventos de negocio a mensajes de socket y decide el ALCANCE:
 *  - Cambios de asiento -> solo al room del vuelo (quien está viendo ese
 *    mapa). Evita mandar tráfico a quien no lo necesita.
 *  - Ocupación y estado del vuelo -> a todos: la lista de búsqueda (H1) y
 *    el dashboard (H4) muestran varios vuelos a la vez y deben actualizarse
 *    sin estar dentro del room de cada uno. El payload es pequeño.
 *
 * Antes de emitir, todo pasa por los mappers: nunca sale un snapshot del
 * dominio (que incluye `lockedBy`) hacia los clientes.
 */
export class SocketIoEventPublisher implements RealtimeEventPublisher {
  constructor(private readonly io: TypedIoServer) {}

  publishSeatLocked(flightId: string, seat: SeatSnapshot): void {
    this.io.to(flightRoom(flightId)).emit('seat.locked', { flightId, seat: SeatMapper.toDto(seat) });
  }

  publishSeatReleased(flightId: string, seat: SeatSnapshot): void {
    this.io.to(flightRoom(flightId)).emit('seat.released', { flightId, seat: SeatMapper.toDto(seat) });
  }

  publishSeatReserved(flightId: string, seat: SeatSnapshot): void {
    this.io.to(flightRoom(flightId)).emit('seat.reserved', { flightId, seat: SeatMapper.toDto(seat) });
  }

  publishFlightStatusChanged(flight: FlightSnapshot): void {
    this.io.emit('flight.statusChanged', FlightMapper.toSummaryDto(flight));
  }

  publishOccupancyUpdated(flightId: string, occupancy: OccupancyMetrics): void {
    this.io.emit('flight.occupancyUpdated', { flightId, occupancy: FlightMapper.toOccupancyDto(occupancy) });
  }

  publishFlightDeparted(flightId: string): void {
    this.io.emit('flight.departed', { flightId });
  }
}
