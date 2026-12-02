import { Flight, FlightStatus } from '../../domain/Flight';
import { Seat, CabinClass, SeatStatus } from '../../domain/Seat';

/**
 * Datos de prueba. Las fechas son RELATIVAS a hoy, para que la demo siempre
 * tenga vuelos futuros sin importar cuándo se ejecute.
 *
 * Configuración de cabina (84 asientos por vuelo):
 *   - Filas 1-3   BUSINESS  columnas A C D F  (pasillo al centro)
 *   - Filas 4-15  ECONOMY   columnas A B C D E F
 */
const BUSINESS_ROWS = 3;
const ECONOMY_LAST_ROW = 15;
const BUSINESS_COLUMNS = ['A', 'C', 'D', 'F'];
const ECONOMY_COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface FlightSeed {
  flightNumber: string;
  origin: string;
  destination: string;
  /** Días desde hoy (0 = hoy). */
  dayOffset: number;
  /** Hora local de salida, "HH:mm" (America/Bogota, UTC-5). */
  departure: string;
  durationMinutes: number;
  price: number;
  status?: FlightStatus;
  /** Asientos que se crean ya vendidos, para la demo (ej. vuelo casi lleno). */
  preReservedSeats?: number;
}

const FLIGHTS: FlightSeed[] = [
  { flightNumber: 'AV9301', origin: 'BOG', destination: 'MDE', dayOffset: 0, departure: '18:30', durationMinutes: 55, price: 289000 },
  { flightNumber: 'AV9305', origin: 'BOG', destination: 'MDE', dayOffset: 1, departure: '07:10', durationMinutes: 55, price: 245000, preReservedSeats: 30 },
  { flightNumber: 'LA4012', origin: 'BOG', destination: 'CTG', dayOffset: 1, departure: '09:45', durationMinutes: 95, price: 412000, status: 'DELAYED' },
  { flightNumber: 'AV8520', origin: 'MDE', destination: 'BOG', dayOffset: 1, departure: '20:15', durationMinutes: 60, price: 260000 },
  // Casi lleno: quedan 2 asientos, sirve para demostrar el paso a agotado.
  { flightNumber: 'VH1150', origin: 'CLO', destination: 'BOG', dayOffset: 2, departure: '06:00', durationMinutes: 65, price: 199000, preReservedSeats: 82 },
  // Retrasado y casi lleno: demuestra que un vuelo puede estar DELAYED y agotado a la vez.
  { flightNumber: 'LA4090', origin: 'CTG', destination: 'BOG', dayOffset: 2, departure: '15:30', durationMinutes: 90, price: 335000, status: 'DELAYED', preReservedSeats: 83 },
];

const BOGOTA_UTC_OFFSET_HOURS = -5;

/** Combina "hoy + N días" con una hora local de Bogotá y devuelve el instante UTC. */
function localDateTime(dayOffset: number, hhmm: string): Date {
  const [hours, minutes] = hhmm.split(':').map(Number);
  const now = new Date();
  // Día actual en Bogotá.
  const bogotaNow = new Date(now.getTime() + BOGOTA_UTC_OFFSET_HOURS * 3600_000);
  return new Date(
    Date.UTC(
      bogotaNow.getUTCFullYear(),
      bogotaNow.getUTCMonth(),
      bogotaNow.getUTCDate() + dayOffset,
      hours - BOGOTA_UTC_OFFSET_HOURS,
      minutes,
    ),
  );
}

function buildSeats(flightId: string, preReserved: number): Seat[] {
  const layout: { seatNumber: string; cabinClass: CabinClass }[] = [];
  for (let row = 1; row <= ECONOMY_LAST_ROW; row++) {
    const isBusiness = row <= BUSINESS_ROWS;
    const columns = isBusiness ? BUSINESS_COLUMNS : ECONOMY_COLUMNS;
    for (const column of columns) {
      layout.push({ seatNumber: `${row}${column}`, cabinClass: isBusiness ? 'BUSINESS' : 'ECONOMY' });
    }
  }

  return layout.map(({ seatNumber, cabinClass }, index) => {
    const status: SeatStatus = index < preReserved ? 'RESERVED' : 'AVAILABLE';
    return new Seat({ id: `${flightId}-${seatNumber}`, flightId, seatNumber, cabinClass, status });
  });
}

/**
 * Ids legibles (ej. "AV9301-20261202") en lugar de UUIDs: facilitan probar
 * la API a mano con curl/Postman y leer los logs.
 */
export function buildSeedFlights(): Flight[] {
  return FLIGHTS.map((seed) => {
    const departureTime = localDateTime(seed.dayOffset, seed.departure);
    const arrivalTime = new Date(departureTime.getTime() + seed.durationMinutes * 60_000);
    const datePart = localDateTime(seed.dayOffset, '12:00').toISOString().slice(0, 10).replace(/-/g, '');
    const id = `${seed.flightNumber}-${datePart}`;

    return new Flight({
      id,
      flightNumber: seed.flightNumber,
      origin: seed.origin,
      destination: seed.destination,
      departureTime,
      arrivalTime,
      price: seed.price,
      status: seed.status,
      seats: buildSeats(id, seed.preReservedSeats ?? 0),
    });
  });
}
