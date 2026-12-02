import { Flight, FlightSnapshot, FlightStatus, OccupancyMetrics } from '../src/domain/Flight';
import { Seat, SeatSnapshot } from '../src/domain/Seat';
import { RealtimeEventPublisher } from '../src/application/ports/RealtimeEventPublisher';
import { IdGenerator } from '../src/application/ports/IdGenerator';
import { InMemoryFlightRepository } from '../src/infrastructure/persistence/InMemoryFlightRepository';
import { InMemoryReservationRepository } from '../src/infrastructure/persistence/InMemoryReservationRepository';

export const FLIGHT_ID = 'flight-1';
export const LOCK_MS = 5 * 60 * 1000;
export const CLIENT_A = 'client-a';
export const CLIENT_B = 'client-b';

export function buildSeat(seatNumber: string, flightId = FLIGHT_ID): Seat {
  return new Seat({ id: seatNumber, flightId, seatNumber, cabinClass: 'ECONOMY' });
}

/** Vuelo de prueba; los ids de asiento son su número ("1A", "1B"...) para que las pruebas se lean fácil. */
export function buildFlight(options: {
  id?: string;
  seats?: string[];
  status?: FlightStatus;
  departureTime?: Date;
  origin?: string;
  destination?: string;
} = {}): Flight {
  const id = options.id ?? FLIGHT_ID;
  // Por defecto, una semana en el futuro respecto al reloj (real o simulado): el vuelo no ha salido.
  const departureTime = options.departureTime ?? new Date(Date.now() + 7 * 24 * 3600_000);
  return new Flight({
    id,
    flightNumber: `AV-${id}`,
    origin: options.origin ?? 'BOG',
    destination: options.destination ?? 'MDE',
    departureTime,
    arrivalTime: new Date(departureTime.getTime() + 60 * 60 * 1000),
    price: 250_000,
    status: options.status,
    seats: (options.seats ?? ['1A', '1B', '1C']).map((n) => buildSeat(n, id)),
  });
}

export type PublishedEvent =
  | { type: 'seat.locked' | 'seat.released' | 'seat.reserved'; flightId: string; seat: SeatSnapshot }
  | { type: 'flight.statusChanged'; flight: FlightSnapshot }
  | { type: 'flight.occupancyUpdated'; flightId: string; occupancy: OccupancyMetrics }
  | { type: 'flight.departed'; flightId: string };

/** Doble de prueba del puerto: en vez de usar Socket.io, guarda los eventos para inspeccionarlos. */
export class RecordingEventPublisher implements RealtimeEventPublisher {
  readonly events: PublishedEvent[] = [];

  publishSeatLocked(flightId: string, seat: SeatSnapshot): void {
    this.events.push({ type: 'seat.locked', flightId, seat });
  }
  publishSeatReleased(flightId: string, seat: SeatSnapshot): void {
    this.events.push({ type: 'seat.released', flightId, seat });
  }
  publishSeatReserved(flightId: string, seat: SeatSnapshot): void {
    this.events.push({ type: 'seat.reserved', flightId, seat });
  }
  publishFlightStatusChanged(flight: FlightSnapshot): void {
    this.events.push({ type: 'flight.statusChanged', flight });
  }
  publishOccupancyUpdated(flightId: string, occupancy: OccupancyMetrics): void {
    this.events.push({ type: 'flight.occupancyUpdated', flightId, occupancy });
  }
  publishFlightDeparted(flightId: string): void {
    this.events.push({ type: 'flight.departed', flightId });
  }

  types(): string[] {
    return this.events.map((e) => e.type);
  }

  clear(): void {
    this.events.length = 0;
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private next = 1;
  generateId(): string {
    return `id-${this.next++}`;
  }
  generateReservationCode(): string {
    return `RES-TEST${this.next++}`;
  }
}

/** Arma un escenario completo con repositorios en memoria y un publicador que registra eventos. */
export function buildScenario(flights: Flight[] = [buildFlight()]) {
  return {
    flightRepository: new InMemoryFlightRepository(flights),
    reservationRepository: new InMemoryReservationRepository(),
    publisher: new RecordingEventPublisher(),
    idGenerator: new SequentialIdGenerator(),
  };
}

export const PASSENGER = { fullName: 'Ana Pérez', email: 'ana@example.com' };
export const PAYMENT = { cardHolder: 'ANA PEREZ', cardNumberLast4: '4242' };
