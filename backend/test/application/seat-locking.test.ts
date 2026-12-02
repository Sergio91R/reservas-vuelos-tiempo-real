import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { LockSeatUseCase, ReleaseSeatUseCase } from '../../src/application/use-cases';
import { SeatNotAvailableError, InvalidLockOwnerError } from '../../src/shared/errors/SeatErrors';
import { FlightNotFoundError } from '../../src/shared/errors/FlightErrors';
import { buildFlight, buildScenario, CLIENT_A, CLIENT_B, FLIGHT_ID, LOCK_MS } from '../helpers';

describe('LockSeatUseCase / ReleaseSeatUseCase (HU2)', () => {
  let scenario: ReturnType<typeof buildScenario>;
  let lockSeat: LockSeatUseCase;
  let releaseSeat: ReleaseSeatUseCase;

  beforeEach(() => {
    mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T12:00:00Z') });
    scenario = buildScenario();
    lockSeat = new LockSeatUseCase(scenario.flightRepository, scenario.publisher, LOCK_MS);
    releaseSeat = new ReleaseSeatUseCase(scenario.flightRepository, scenario.publisher);
  });

  afterEach(() => mock.timers.reset());

  it('bloquear notifica seat.locked y la nueva ocupación', () => {
    lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });

    assert.deepEqual(scenario.publisher.types(), ['seat.locked', 'flight.occupancyUpdated']);
  });

  it('dos clientes piden el mismo asiento a la vez: solo uno lo obtiene', async () => {
    // Ambas peticiones se lanzan "en paralelo"; el event loop de Node las ejecuta una tras otra.
    const results = await Promise.allSettled([
      Promise.resolve().then(() => lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A })),
      Promise.resolve().then(() => lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_B })),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok((rejected[0] as PromiseRejectedResult).reason instanceof SeatNotAvailableError);
    assert.equal(scenario.publisher.types().filter((t) => t === 'seat.locked').length, 1);
  });

  it('un bloqueo rechazado no emite ningún evento', () => {
    lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
    scenario.publisher.clear();

    assert.throws(() => lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_B }), SeatNotAvailableError);
    assert.deepEqual(scenario.publisher.events, []);
  });

  it('vuelo inexistente', () => {
    assert.throws(() => lockSeat.execute({ flightId: 'nope', seatId: '1A', clientId: CLIENT_A }), FlightNotFoundError);
  });

  it('bloquear el último asiento disponible avisa que el vuelo se agotó', () => {
    const s = buildScenario([buildFlight({ seats: ['1A'] })]);
    new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS).execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });

    const statusEvent = s.publisher.events.find((e) => e.type === 'flight.statusChanged');
    assert.ok(statusEvent && statusEvent.type === 'flight.statusChanged');
    assert.equal(statusEvent.flight.soldOut, true);
  });

  describe('liberación', () => {
    it('el dueño libera y se notifica seat.released', () => {
      lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });
      scenario.publisher.clear();

      const seat = releaseSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });

      assert.equal(seat.status, 'AVAILABLE');
      assert.deepEqual(scenario.publisher.types(), ['seat.released', 'flight.occupancyUpdated']);
    });

    it('otro cliente no puede liberar un bloqueo ajeno', () => {
      lockSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });

      assert.throws(() => releaseSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_B }), InvalidLockOwnerError);
    });

    it('liberar un asiento que no estaba bloqueado no emite eventos falsos', () => {
      releaseSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });

      assert.deepEqual(scenario.publisher.events, []);
    });

    it('liberar un asiento ya comprado no emite seat.released', () => {
      const flight = scenario.flightRepository.findById(FLIGHT_ID)!;
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      flight.confirmSeat('1A', CLIENT_A);

      releaseSeat.execute({ flightId: FLIGHT_ID, seatId: '1A', clientId: CLIENT_A });

      assert.equal(flight.getSeat('1A').status, 'RESERVED');
      assert.deepEqual(scenario.publisher.events, []);
    });
  });
});
