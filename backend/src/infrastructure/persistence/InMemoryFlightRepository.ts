import { Flight } from '../../domain/Flight';
import { FlightRepository, FlightSearchCriteria } from '../../application/ports/FlightRepository';
import { APP_TIMEZONE } from '../../shared/constants';

/** Formatea una fecha como yyyy-mm-dd en la zona horaria de la app. */
const toLocalIsoDate = (() => {
  // 'en-CA' produce el formato yyyy-mm-dd de forma nativa.
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return (date: Date): string => formatter.format(date);
})();

const normalize = (value: string): string => value.trim().toUpperCase();

/**
 * Implementación en memoria del puerto FlightRepository.
 *
 * Punto clave: guarda UNA sola instancia de Flight por id y siempre devuelve
 * esa misma referencia (no copias). Así, dos peticiones concurrentes que
 * intentan bloquear el mismo asiento operan sobre el mismo objeto, y como
 * Node ejecuta cada caso de uso de forma síncrona, la segunda ve el cambio
 * de la primera y falla con SeatNotAvailableError: no hay double-booking.
 */
export class InMemoryFlightRepository implements FlightRepository {
  private readonly flights = new Map<string, Flight>();

  constructor(initialFlights: Flight[] = []) {
    initialFlights.forEach((flight) => this.flights.set(flight.id, flight));
  }

  findById(flightId: string): Flight | undefined {
    return this.flights.get(flightId);
  }

  findAll(): Flight[] {
    return Array.from(this.flights.values());
  }

  search(criteria: FlightSearchCriteria): Flight[] {
    const origin = criteria.origin ? normalize(criteria.origin) : undefined;
    const destination = criteria.destination ? normalize(criteria.destination) : undefined;
    const date = criteria.date?.trim();

    return this.findAll()
      .filter((flight) => !origin || normalize(flight.origin) === origin)
      .filter((flight) => !destination || normalize(flight.destination) === destination)
      .filter((flight) => !date || toLocalIsoDate(flight.departureTime) === date)
      .sort((a, b) => a.departureTime.getTime() - b.departureTime.getTime());
  }

  save(flight: Flight): void {
    // En memoria el objeto ya está mutado in situ; solo garantizamos que
    // quede registrado (útil si un caso de uso futuro crea vuelos nuevos).
    this.flights.set(flight.id, flight);
  }
}
