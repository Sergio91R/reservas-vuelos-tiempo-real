import { SeatDto } from './seat.dto';
import { FlightSummaryDto, OccupancyDto } from './flight.dto';

/**
 * Nombres de eventos centralizados: el front y el back usan las mismas
 * constantes, así un typo es un error de compilación y no un bug silencioso.
 */
export const SocketEvents = {
  // cliente -> servidor
  JOIN_FLIGHT: 'flight.join',
  LEAVE_FLIGHT: 'flight.leave',

  // servidor -> cliente (room del vuelo: solo quien mira ese mapa)
  SEAT_LOCKED: 'seat.locked',
  SEAT_RELEASED: 'seat.released',
  SEAT_RESERVED: 'seat.reserved',

  // servidor -> cliente (broadcast global: lista de búsqueda y dashboard)
  OCCUPANCY_UPDATED: 'flight.occupancyUpdated',
  FLIGHT_STATUS_CHANGED: 'flight.statusChanged',
} as const;

export interface SeatEventPayload {
  flightId: string;
  seat: SeatDto;
}

export interface OccupancyEventPayload {
  flightId: string;
  occupancy: OccupancyDto;
}

/**
 * Tipado para Socket.io: `new Server<ClientToServerEvents, ServerToClientEvents>()`
 * en el back y `Socket<ServerToClientEvents, ClientToServerEvents>` en el front.
 */
export interface ServerToClientEvents {
  'seat.locked': (payload: SeatEventPayload) => void;
  'seat.released': (payload: SeatEventPayload) => void;
  'seat.reserved': (payload: SeatEventPayload) => void;
  'flight.occupancyUpdated': (payload: OccupancyEventPayload) => void;
  /** Cambió el estado operacional (retraso/cancelación) o se agotó / volvió a tener cupo. */
  'flight.statusChanged': (payload: FlightSummaryDto) => void;
}

/**
 * El socket es SOLO de lectura/suscripción: las acciones (bloquear, liberar,
 * confirmar) van por REST con el header X-Client-Id. Por eso el socket no
 * necesita identificar al cliente.
 */
export interface ClientToServerEvents {
  'flight.join': (payload: { flightId: string }) => void;
  'flight.leave': (payload: { flightId: string }) => void;
}
