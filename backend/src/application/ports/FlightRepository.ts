import { Flight } from '../../domain/Flight';

export interface FlightSearchCriteria {
  origin?: string;
  destination?: string;
  /** Fecha en formato ISO (yyyy-mm-dd); filtra por la fecha de salida. */
  date?: string;
}

/**
 * Puerto de persistencia de vuelos. La implementación in-memory vive en
 * infrastructure/persistence; el día de mañana podría cambiarse por una
 * implementación con Postgres/Prisma sin tocar los casos de uso.
 */
export interface FlightRepository {
  findById(flightId: string): Flight | undefined;
  findAll(): Flight[];
  search(criteria: FlightSearchCriteria): Flight[];
  /**
   * Persiste los cambios del aggregate. En la implementación in-memory es
   * prácticamente un no-op (el objeto ya está mutado in situ), pero se
   * mantiene explícito para no acoplar los casos de uso a ese detalle.
   */
  save(flight: Flight): void;
}
