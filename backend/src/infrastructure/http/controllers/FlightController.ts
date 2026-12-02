import { RequestHandler } from 'express';
import { GetFlightUseCase, SearchFlightsUseCase } from '../../../application/use-cases';
import { FlightMapper } from '../../../application/mappers';
import type { FlightDetailDto, FlightSummaryDto } from '@shared/contracts';
import { optionalClientId } from '../clientId';
import { parseSearchQuery } from '../validation';

type FlightParams = { flightId: string };

/**
 * Endpoints públicos de vuelos (pasajeros). La ocupación por vuelo y el cambio
 * de estado son del administrador: ver AdminController.
 *
 * Controllers "delgados": validan/parsean la entrada, llaman al caso de uso
 * y mapean la salida a DTO. Cero lógica de negocio aquí.
 */
export class FlightController {
  constructor(
    private readonly searchFlights: SearchFlightsUseCase,
    private readonly getFlight: GetFlightUseCase,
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
}
