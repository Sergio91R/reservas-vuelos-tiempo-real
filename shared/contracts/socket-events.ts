import type { SeatDto } from './seat.dto';
import type { FlightSummaryDto, OccupancyDto } from './flight.dto';

/**
 * Contrato de eventos de Socket.io, SOLO TIPOS (sin código en tiempo de
 * ejecución). El nombre de cada evento es la clave de la interfaz:
 * `io.emit('seat.lockd', …)` con un typo no compila, ni en el back
 * (`Server<ClientToServerEvents, ServerToClientEvents>`) ni en el front
 * (`Socket<ServerToClientEvents, ClientToServerEvents>`).
 *
 * Alcance de cada evento:
 *  - seat.*                   -> solo el room del vuelo (quien mira ese mapa)
 *  - flight.occupancyUpdated  -> todos (lista de búsqueda y dashboard)
 *  - flight.statusChanged     -> todos (lista de búsqueda, H1)
 *  - flight.departed          -> todos (el vuelo salió: se retira de las listas)
 */

export interface SeatEventPayload {
  flightId: string;
  seat: SeatDto;
}

export interface OccupancyEventPayload {
  flightId: string;
  occupancy: OccupancyDto;
}

export interface ServerToClientEvents {
  'seat.locked': (payload: SeatEventPayload) => void;
  'seat.released': (payload: SeatEventPayload) => void;
  'seat.reserved': (payload: SeatEventPayload) => void;
  'flight.occupancyUpdated': (payload: OccupancyEventPayload) => void;
  /** Cambió el estado operacional (retraso/cancelación) o se agotó / volvió a tener cupo. */
  'flight.statusChanged': (payload: FlightSummaryDto) => void;
  /** El vuelo salió (hora estimada): deja de ofrecerse y no admite reservas. */
  'flight.departed': (payload: { flightId: string }) => void;
}

/**
 * El socket es SOLO de suscripción: las acciones (bloquear, liberar,
 * confirmar) van por REST con el header X-Client-Id. Por eso el socket no
 * necesita identificar al cliente.
 */
export interface ClientToServerEvents {
  'flight.join': (payload: { flightId: string }) => void;
  'flight.leave': (payload: { flightId: string }) => void;
}
