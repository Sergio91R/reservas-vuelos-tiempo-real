import { SocketEvents } from '../../shared/contracts';
import { flightRoom, TypedIoServer } from './SocketIoEventPublisher';

/** Ids de vuelo esperados: letras, números y guiones (ej. "AV9301-20261202"). */
const FLIGHT_ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

const isValidFlightId = (payload: unknown): payload is { flightId: string } =>
  typeof payload === 'object' &&
  payload !== null &&
  typeof (payload as { flightId?: unknown }).flightId === 'string' &&
  FLIGHT_ID_PATTERN.test((payload as { flightId: string }).flightId);

/**
 * Gateway de entrada por WebSocket: gestiona a qué vuelos está suscrito
 * cada cliente (rooms de Socket.io). No ejecuta casos de uso.
 *
 * - `flight.join`: el cliente abre el mapa de asientos de un vuelo y
 *   empieza a recibir seat.locked/released/reserved de ese vuelo.
 * - `flight.leave`: sale del mapa (navega a otra pantalla).
 * - Al desconectarse, Socket.io lo saca de todos sus rooms automáticamente.
 *   Sus asientos bloqueados NO se liberan al desconectar: si recarga la
 *   página los recupera (myLockedSeatIds); si no vuelve, vencen solos.
 *
 * Los eventos globales (estado del vuelo, ocupación) llegan a todo socket
 * conectado, sin necesidad de join.
 */
export function registerSocketGateway(io: TypedIoServer): void {
  io.on('connection', (socket) => {
    socket.on(SocketEvents.JOIN_FLIGHT, (payload) => {
      // El payload viene de la red: el tipado de TS no garantiza su forma.
      if (!isValidFlightId(payload)) return;
      void socket.join(flightRoom(payload.flightId));
    });

    socket.on(SocketEvents.LEAVE_FLIGHT, (payload) => {
      if (!isValidFlightId(payload)) return;
      void socket.leave(flightRoom(payload.flightId));
    });
  });
}
