import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  GetFlightOccupancyUseCase,
  LockSeatUseCase,
  ReleaseExpiredLocksUseCase,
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
  it('cambia el estado y lo notifica a todos', () => {
    const s = buildScenario();

    const snapshot = new UpdateFlightStatusUseCase(s.flightRepository, s.publisher).execute({ flightId: FLIGHT_ID, status: 'DELAYED' });

    assert.equal(snapshot.status, 'DELAYED');
    assert.deepEqual(s.publisher.types(), ['flight.statusChanged']);
  });
});
