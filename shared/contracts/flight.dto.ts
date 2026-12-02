import type { SeatDto } from './seat.dto';

/** Estado operacional. "Agotado" va aparte (`soldOut`): un vuelo puede estar DELAYED y agotado. */
export type FlightStatusDto = 'SCHEDULED' | 'DELAYED' | 'CANCELLED';

export interface OccupancyDto {
  total: number;
  available: number;
  locked: number;
  reserved: number;
}

/** GET /api/flights?origin=&destination=&date= (query string). */
export interface SearchFlightsQueryDto {
  origin?: string;
  destination?: string;
  /** yyyy-mm-dd */
  date?: string;
}

/**
 * Elemento de la lista de resultados (Historia 1). No lleva el mapa de
 * asientos para que la búsqueda sea liviana; la ocupación sí, para mostrar
 * "quedan N asientos".
 */
export interface FlightSummaryDto {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  price: number;
  status: FlightStatusDto;
  /** true si no queda ningún asiento disponible (derivado de la ocupación). */
  soldOut: boolean;
  occupancy: OccupancyDto;
}

/** GET /api/flights/:flightId — detalle con mapa de asientos (Historia 2). */
export interface FlightDetailDto extends FlightSummaryDto {
  seats: SeatDto[];
  /**
   * Asientos que tiene bloqueados el cliente que hace la petición (según su
   * header X-Client-Id). Permite restaurar la selección tras recargar la
   * página sin exponer quién bloqueó los demás.
   */
  myLockedSeatIds: string[];
  /** Hora del servidor (ISO) al responder: el front corrige el desfase de su reloj. */
  serverNow: string;
}

/** PATCH /api/flights/:flightId/status — simulación de retraso/cancelación. */
export interface UpdateFlightStatusRequestDto {
  status: FlightStatusDto;
}
