import { SeatSnapshot } from '../../domain/Seat';
import { FlightSnapshot, OccupancyMetrics } from '../../domain/Flight';

/**
 * Puerto de salida para notificaciones en tiempo real. Los casos de uso
 * hablan en términos de negocio ("se bloqueó este asiento"), no de
 * Socket.io/rooms/eventos de bajo nivel — eso lo resuelve la implementación
 * en infrastructure/websocket (SocketIoEventPublisher).
 */
export interface RealtimeEventPublisher {
  publishSeatLocked(flightId: string, seat: SeatSnapshot): void;
  publishSeatReleased(flightId: string, seat: SeatSnapshot): void;
  publishSeatReserved(flightId: string, seat: SeatSnapshot): void;
  publishFlightStatusChanged(flight: FlightSnapshot): void;
  publishOccupancyUpdated(flightId: string, occupancy: OccupancyMetrics): void;
  /** El vuelo salió: deja de ofrecerse en búsqueda y dashboard. */
  publishFlightDeparted(flightId: string): void;
}
