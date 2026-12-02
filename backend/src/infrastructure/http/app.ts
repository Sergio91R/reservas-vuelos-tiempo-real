import express, { Express } from 'express';
import cors from 'cors';
import { FlightController } from './controllers/FlightController';
import { ReservationController } from './controllers/ReservationController';
import { createApiRouter } from './routes/apiRouter';
import { errorHandler, notFoundHandler } from './errorHandler';
import { CLIENT_ID_HEADER } from './clientId';
import { AdminController } from './controllers/AdminController';
import { AdminAuthService } from './auth/AdminAuthService';

export interface AppDependencies {
  flightController: FlightController;
  reservationController: ReservationController;
  adminController: AdminController;
  adminAuth: AdminAuthService;
  corsOrigin: string;
}

/**
 * Crea la app de Express SIN levantar el servidor. Separarlo de server.ts
 * permite testear la API (ej. con supertest) sin abrir puertos.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors({ origin: deps.corsOrigin, allowedHeaders: ['Content-Type', 'Authorization', CLIENT_ID_HEADER] }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api', createApiRouter(deps.flightController, deps.reservationController, deps.adminController, deps.adminAuth));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
