import { Router } from 'express';
import { FlightController } from '../controllers/FlightController';
import { ReservationController } from '../controllers/ReservationController';

/**
 * Mapa completo de la API REST (montado bajo /api):
 *
 *   GET    /flights                               H1  búsqueda
 *   GET    /flights/:flightId                     H2  detalle + mapa de asientos
 *   GET    /flights/:flightId/occupancy           H4  métricas
 *   PATCH  /flights/:flightId/status                  simular retraso/cancelación
 *   POST   /flights/:flightId/seats/:seatId/lock  H2  bloquear asiento
 *   DELETE /flights/:flightId/seats/:seatId/lock  H2  liberar asiento
 *   POST   /flights/:flightId/reservations        H3  confirmar compra
 */
export function createApiRouter(flights: FlightController, reservations: ReservationController): Router {
  const router = Router();

  router.get('/flights', flights.search);
  router.get('/flights/:flightId', flights.detail);
  router.get('/flights/:flightId/occupancy', flights.occupancy);
  router.patch('/flights/:flightId/status', flights.updateStatus);

  router.post('/flights/:flightId/seats/:seatId/lock', reservations.lock);
  router.delete('/flights/:flightId/seats/:seatId/lock', reservations.release);
  router.post('/flights/:flightId/reservations', reservations.confirm);

  return router;
}
