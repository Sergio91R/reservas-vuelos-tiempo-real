import { Router } from 'express';
import { FlightController } from '../controllers/FlightController';
import { ReservationController } from '../controllers/ReservationController';
import { AdminController } from '../controllers/AdminController';
import { AdminAuthService } from '../auth/AdminAuthService';
import { requireAdmin } from '../auth/requireAdmin';

/**
 * Mapa completo de la API REST (montado bajo /api):
 *
 * Pasajeros (públicos; las acciones sobre asientos exigen X-Client-Id)
 *   GET    /flights                                    H1  búsqueda
 *   GET    /flights/:flightId                          H2  detalle + mapa de asientos
 *   POST   /flights/:flightId/seats/:seatId/lock       H2  bloquear asiento
 *   DELETE /flights/:flightId/seats/:seatId/lock       H2  liberar asiento
 *   POST   /flights/:flightId/reservations             H3  confirmar compra
 *
 * Administrador (Authorization: Bearer <token>, salvo el login)
 *   POST   /admin/session                              H4  iniciar sesión
 *   GET    /admin/session                              H4  validar la sesión
 *   DELETE /admin/session                              H4  cerrar sesión
 *   GET    /admin/flights                              H4  datos del dashboard
 *   GET    /admin/flights/:flightId/occupancy          H4  métricas de un vuelo
 *   PATCH  /admin/flights/:flightId/status             H1  retrasar / cancelar
 */
export function createApiRouter(
  flights: FlightController,
  reservations: ReservationController,
  admin: AdminController,
  adminAuth: AdminAuthService,
): Router {
  const router = Router();

  router.get('/flights', flights.search);
  router.get('/flights/:flightId', flights.detail);

  router.post('/flights/:flightId/seats/:seatId/lock', reservations.lock);
  router.delete('/flights/:flightId/seats/:seatId/lock', reservations.release);
  router.post('/flights/:flightId/reservations', reservations.confirm);

  router.post('/admin/session', admin.login);
  const onlyAdmin = requireAdmin(adminAuth);
  router.get('/admin/session', onlyAdmin, admin.session);
  router.delete('/admin/session', onlyAdmin, admin.logout);
  router.get('/admin/flights', onlyAdmin, admin.flights);
  router.get('/admin/flights/:flightId/occupancy', onlyAdmin, admin.occupancy);
  router.patch('/admin/flights/:flightId/status', onlyAdmin, admin.updateStatus);

  return router;
}
