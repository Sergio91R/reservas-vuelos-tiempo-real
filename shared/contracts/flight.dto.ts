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
  /** Hora programada (la del boleto). */
  scheduledDepartureTime: string;
  /** Horas ESTIMADAS: las programadas más el retraso. Son las que se muestran. */
  departureTime: string;
  arrivalTime: string;
  /** Retraso total en minutos (0 si no está retrasado). */
  delayMinutes: number;
  price: number;
  status: FlightStatusDto;
  /** Motivo informado por la aerolínea al cancelar, si lo dio. */
  cancellationReason: string | null;
  /** true si no queda ningún asiento disponible (derivado de la ocupación). */
  soldOut: boolean;
  /**
   * true si el vuelo ya salió (hora estimada). La búsqueda y el dashboard no
   * los incluyen; solo puede llegar en el detalle de un vuelo abierto por URL.
   */
  departed: boolean;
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

/**
 * PATCH /api/admin/flights/:flightId/status — la aerolínea cambia el estado.
 *  - DELAYED: retraso TOTAL en minutos respecto a la hora programada (1 a 1440).
 *  - CANCELLED: definitiva; libera los asientos en proceso de compra.
 */
export type UpdateFlightStatusRequestDto =
  | { status: 'SCHEDULED' }
  | { status: 'DELAYED'; delayMinutes: number }
  | { status: 'CANCELLED'; reason?: string };
