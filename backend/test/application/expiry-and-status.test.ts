import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  CloseDepartedFlightsUseCase,
  GetFlightOccupancyUseCase,
  LockSeatUseCase,
  ReleaseExpiredLocksUseCase,
  SearchFlightsUseCase,
  UpdateFlightStatusUseCase,
} from '../../src/application/use-cases';
import { buildFlight, buildScenario, CLIENT_A, FLIGHT_ID, LOCK_MS } from '../helpers';

describe('ReleaseExpiredLocksUseCase (vencimiento, HU2 y HU4)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T12:00:00Z') }));
  afterEach(() => mock.timers.reset());

  it('al vencer un bloqueo, el barrido emite seat.released y la nueva ocupación', () => {
    const s = buildScenario();
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    s.publisher.clear();
    mock.timers.tick(LOCK_MS);

    new ReleaseExpiredLocksUseCase(s.flightRepository, s.publisher).execute();

    assert.deepEqual(s.publisher.types(), ['seat.released', 'flight.occupancyUpdated']);
  });

  it('el evento se emite aunque alguien haya consultado el vuelo antes del barrido (regresión del vencimiento silencioso)', () => {
    const s = buildScenario();
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    s.publisher.clear();
    mock.timers.tick(LOCK_MS);

    // Lecturas entre el vencimiento y el barrido (detalle del vuelo, dashboard...).
    new GetFlightOccupancyUseCase(s.flightRepository).execute(FLIGHT_ID);
    s.flightRepository.findById(FLIGHT_ID)!.toSnapshot();

    new ReleaseExpiredLocksUseCase(s.flightRepository, s.publisher).execute();

    assert.ok(s.publisher.types().includes('seat.released'));
  });

  it('sin bloqueos vencidos no emite nada', () => {
    const s = buildScenario();
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    s.publisher.clear();

    new ReleaseExpiredLocksUseCase(s.flightRepository, s.publisher).execute();

    assert.deepEqual(s.publisher.events, []);
  });

  it('un vuelo agotado por bloqueos vencidos vuelve a tener cupo y se avisa a la búsqueda (HU1)', () => {
    const s = buildScenario([buildFlight({ seats: ['1A'] })]);
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    s.publisher.clear();
    mock.timers.tick(LOCK_MS);

    new ReleaseExpiredLocksUseCase(s.flightRepository, s.publisher).execute();

    const statusEvent = s.publisher.events.find((e) => e.type === 'flight.statusChanged');
    assert.ok(statusEvent && statusEvent.type === 'flight.statusChanged');
    assert.equal(statusEvent.flight.soldOut, false);
  });
});

describe('UpdateFlightStatusUseCase (HU1)', () => {
  it('un retraso cambia la hora estimada y se notifica a todos', () => {
    const s = buildScenario();
    const scheduled = s.flightRepository.findById(FLIGHT_ID)!.departureTime.getTime();

    const snapshot = new UpdateFlightStatusUseCase(s.flightRepository, s.publisher).execute({ flightId: FLIGHT_ID, status: 'DELAYED', delayMinutes: 45 });

    assert.equal(snapshot.status, 'DELAYED');
    assert.equal(snapshot.delayMinutes, 45);
    assert.equal(Date.parse(snapshot.departureTime), scheduled + 45 * 60_000);
    assert.equal(Date.parse(snapshot.scheduledDepartureTime), scheduled);
    assert.deepEqual(s.publisher.types(), ['flight.statusChanged']);
  });

  it('cancelar libera los bloqueos y avisa primero la cancelación, luego los asientos', () => {
    const s = buildScenario();
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    s.publisher.clear();

    const snapshot = new UpdateFlightStatusUseCase(s.flightRepository, s.publisher).execute({ flightId: FLIGHT_ID, status: 'CANCELLED', reason: 'Mal tiempo' });

    assert.equal(snapshot.cancellationReason, 'Mal tiempo');
    assert.equal(snapshot.occupancy.locked, 0);
    assert.deepEqual(s.publisher.types(), ['flight.statusChanged', 'seat.released', 'flight.occupancyUpdated']);
  });
});

describe('CloseDepartedFlightsUseCase (vuelos que ya salieron)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T12:00:00Z') }));
  afterEach(() => mock.timers.reset());

  const departingIn = (minutes: number) => buildFlight({ departureTime: new Date(Date.now() + minutes * 60_000) });

  it('al llegar la hora de salida avisa una sola vez y libera los bloqueos', () => {
    const s = buildScenario([departingIn(30)]);
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS * 100).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    s.publisher.clear();
    const job = new CloseDepartedFlightsUseCase(s.flightRepository, s.publisher);

    job.execute();
    assert.deepEqual(s.publisher.events, [], 'todavía no sale');

    mock.timers.tick(30 * 60_000);
    job.execute();
    assert.deepEqual(s.publisher.types(), ['flight.departed', 'seat.released', 'flight.occupancyUpdated']);

    s.publisher.clear();
    job.execute();
    assert.deepEqual(s.publisher.events, [], 'no se repite');
  });

  it('un retraso corre la salida: el vuelo sigue disponible hasta la nueva hora', () => {
    const s = buildScenario([departingIn(30)]);
    new UpdateFlightStatusUseCase(s.flightRepository, s.publisher).execute({ flightId: FLIGHT_ID, status: 'DELAYED', delayMinutes: 60 });
    s.publisher.clear();
    const job = new CloseDepartedFlightsUseCase(s.flightRepository, s.publisher);

    mock.timers.tick(45 * 60_000);
    job.execute();
    assert.deepEqual(s.publisher.events, []);
    assert.equal(new SearchFlightsUseCase(s.flightRepository).execute({}).length, 1);

    mock.timers.tick(45 * 60_000);
    job.execute();
    assert.deepEqual(s.publisher.types(), ['flight.departed']);
  });

  it('la búsqueda no ofrece vuelos que ya salieron', () => {
    const s = buildScenario([departingIn(10)]);
    const search = new SearchFlightsUseCase(s.flightRepository);
    assert.equal(search.execute({}).length, 1);

    mock.timers.tick(10 * 60_000);

    assert.equal(search.execute({}).length, 0);
  });
});
