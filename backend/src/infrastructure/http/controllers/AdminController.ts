import { RequestHandler } from 'express';
import type { AdminSessionDto, FlightSummaryDto, OccupancyDto } from '@shared/contracts';
import {
  GetFlightOccupancyUseCase,
  SearchFlightsUseCase,
  UpdateFlightStatusUseCase,
} from '../../../application/use-cases';
import { FlightMapper } from '../../../application/mappers';
import { AdminAuthService, AdminSession } from '../auth/AdminAuthService';
import { AuthenticationError, adminSessionOf, bearerToken } from '../auth/requireAdmin';
import { parseAdminLogin, parseUpdateFlightStatus } from '../validation';

type FlightParams = { flightId: string };

const toSessionDto = (session: AdminSession): AdminSessionDto => ({
  token: session.token,
  username: session.username,
  expiresAt: session.expiresAt.toISOString(),
});

/**
 * HU4: endpoints del administrador. Todos (salvo el login) pasan antes por
 * `requireAdmin`. Reutilizan los mismos casos de uso que la parte pública:
 * lo que cambia es QUIÉN puede llamarlos, no la lógica de negocio.
 */
export class AdminController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly searchFlights: SearchFlightsUseCase,
    private readonly getOccupancy: GetFlightOccupancyUseCase,
    private readonly updateFlightStatus: UpdateFlightStatusUseCase,
  ) {}

  /** POST /api/admin/session */
  login: RequestHandler<Record<string, never>, AdminSessionDto> = (req, res) => {
    const { username, password } = parseAdminLogin(req.body);
    const session = this.auth.login(username, password);
    if (!session) throw new AuthenticationError('INVALID_CREDENTIALS', 'Usuario o contraseña incorrectos.');
    res.status(201).json(toSessionDto(session));
  };

  /** GET /api/admin/session — valida que la sesión guardada en el navegador siga vigente. */
  session: RequestHandler<Record<string, never>, AdminSessionDto> = (req, res) => {
    res.json(toSessionDto(adminSessionOf(req)));
  };

  /** DELETE /api/admin/session */
  logout: RequestHandler = (req, res) => {
    const token = bearerToken(req);
    if (token) this.auth.logout(token);
    res.status(204).end();
  };

  /** GET /api/admin/flights — todos los vuelos con su ocupación (datos del dashboard). */
  flights: RequestHandler<Record<string, never>, FlightSummaryDto[]> = (_req, res) => {
    res.json(this.searchFlights.execute({}).map(FlightMapper.toSummaryDto));
  };

  /** GET /api/admin/flights/:flightId/occupancy */
  occupancy: RequestHandler<FlightParams, OccupancyDto> = (req, res) => {
    res.json(FlightMapper.toOccupancyDto(this.getOccupancy.execute(req.params.flightId)));
  };

  /** PATCH /api/admin/flights/:flightId/status — la aerolínea retrasa (con minutos), cancela o reprograma a tiempo. */
  updateStatus: RequestHandler<FlightParams, FlightSummaryDto> = (req, res) => {
    const change = parseUpdateFlightStatus(req.body);
    const snapshot = this.updateFlightStatus.execute({ flightId: req.params.flightId, ...change });
    res.json(FlightMapper.toSummaryDto(snapshot));
  };
}
