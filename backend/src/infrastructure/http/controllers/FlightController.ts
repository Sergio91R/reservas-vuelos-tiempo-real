import { RequestHandler } from 'express';
import {
  GetFlightOccupancyUseCase,
  GetFlightUseCase,
  SearchFlightsUseCase,
  UpdateFlightStatusUseCase,
} from '../../../application/use-cases';
import { FlightMapper } from '../../../application/mappers';
import { FlightDetailDto, FlightSummaryDto, OccupancyDto } from '../../../shared/contracts';
import { optionalClientId } from '../clientId';
import { parseSearchQuery, parseUpdateFlightStatus } from '../validation';

type FlightParams = { flightId: string };

/**
 * Controllers "delgados": validan/parsean la entrada, llaman al caso de uso
 * y mapean la salida a DTO. Cero lógica de negocio aquí.
 */
export class FlightController {
  constructor(
    private readonly searchFlights: SearchFlightsUseCase,
    private readonly getFlight: GetFlightUseCase,
    private readonly getOccupancy: GetFlightOccupancyUseCase,
    private readonly updateFlightStatus: UpdateFlightStatusUseCase,
  ) {}

  /** GET /api/flights?origin=&destination=&date= */
  search: RequestHandler<Record<string, never>, FlightSummaryDto[]> = (req, res) => {
    const criteria = parseSearchQuery(req.query);
    res.json(this.searchFlights.execute(criteria).map(FlightMapper.toSummaryDto));
  };

  /** GET /api/flights/:flightId  (X-Client-Id opcional) */
  detail: RequestHandler<FlightParams, FlightDetailDto> = (req, res) => {
    const snapshot = this.getFlight.execute(req.params.flightId);
    res.json(FlightMapper.toDetailDto(snapshot, optionalClientId(req)));
  };

  /** GET /api/flights/:flightId/occupancy */
  occupancy: RequestHandler<FlightParams, OccupancyDto> = (req, res) => {
    res.json(FlightMapper.toOccupancyDto(this.getOccupancy.execute(req.params.flightId)));
  };

  /** PATCH /api/flights/:flightId/status  — simulación (retraso/cancelación) */
  updateStatus: RequestHandler<FlightParams, FlightSummaryDto> = (req, res) => {
    const { status } = parseUpdateFlightStatus(req.body);
    const snapshot = this.updateFlightStatus.execute({ flightId: req.params.flightId, status });
    res.json(FlightMapper.toSummaryDto(snapshot));
  };
}
