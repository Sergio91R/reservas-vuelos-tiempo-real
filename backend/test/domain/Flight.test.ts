import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FlightNotBookableError } from '../../src/shared/errors/FlightErrors';
import { SeatNotFoundError } from '../../src/shared/errors/SeatErrors';
import { buildFlight, CLIENT_A, CLIENT_B, LOCK_MS } from '../helpers';

describe('Flight (aggregate root)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T12:00:00Z') }));
  afterEach(() => mock.timers.reset());

  it('rechaza un asiento que no pertenece al vuelo', () => {
    const flight = buildFlight();

    assert.throws(() => flight.lockSeat('99Z', CLIENT_A, LOCK_MS), SeatNotFoundError);
  });

  describe('vuelo cancelado', () => {
    it('no admite bloqueos', () => {
      const flight = buildFlight({ status: 'CANCELLED' });

      assert.throws(() => flight.lockSeat('1A', CLIENT_A, LOCK_MS), FlightNotBookableError);
      assert.equal(flight.getSeat('1A').status, 'AVAILABLE');
    });

    it('no admite confirmar un asiento bloqueado antes de la cancelación', () => {
      const flight = buildFlight();
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      flight.changeStatus('CANCELLED');

      assert.throws(() => flight.confirmSeat('1A', CLIENT_A), FlightNotBookableError);
    });

    it('sí permite liberar los asientos bloqueados', () => {
      const flight = buildFlight();
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      flight.changeStatus('CANCELLED');

      flight.releaseSeat('1A', CLIENT_A);

      assert.equal(flight.getSeat('1A').status, 'AVAILABLE');
    });
  });

  describe('agotado (soldOut)', () => {
    it('se agota cuando no queda ningún asiento disponible, contando los bloqueados', () => {
      const flight = buildFlight({ seats: ['1A', '1B'] });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      assert.equal(flight.isSoldOut, false);

      flight.lockSeat('1B', CLIENT_B, LOCK_MS);

      assert.equal(flight.isSoldOut, true);
    });

    it('vuelve a tener cupo cuando se libera un asiento', () => {
      const flight = buildFlight({ seats: ['1A'] });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);

      flight.releaseSeat('1A', CLIENT_A);

      assert.equal(flight.isSoldOut, false);
    });

    it('un vuelo retrasado también puede estar agotado (son independientes)', () => {
      const flight = buildFlight({ seats: ['1A'], status: 'DELAYED' });

      flight.lockSeat('1A', CLIENT_A, LOCK_MS);

      assert.equal(flight.status, 'DELAYED');
      assert.equal(flight.isSoldOut, true);
    });

    it('cambiar el estado operacional no borra el agotado', () => {
      const flight = buildFlight({ seats: ['1A'], status: 'DELAYED' });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);

      flight.changeStatus('SCHEDULED');

      assert.equal(flight.isSoldOut, true);
      assert.equal(flight.toSnapshot().soldOut, true);
    });
  });

  describe('barrido de bloqueos vencidos', () => {
    it('libera solo los vencidos y devuelve exactamente los que cambiaron', () => {
      const flight = buildFlight({ seats: ['1A', '1B', '1C'] });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      mock.timers.tick(60_000);
      flight.lockSeat('1B', CLIENT_B, LOCK_MS);
      mock.timers.tick(LOCK_MS - 60_000); // vence 1A; a 1B le queda 1 minuto

      const released = flight.sweepExpiredLocks();

      assert.deepEqual(released.map((s) => s.seatNumber), ['1A']);
      assert.equal(flight.getSeat('1B').status, 'LOCKED');
      assert.deepEqual(flight.sweepExpiredLocks(), [], 'un segundo barrido no repite eventos');
    });

    it('un vuelo agotado por bloqueos vuelve a tener cupo al barrer', () => {
      const flight = buildFlight({ seats: ['1A'] });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      mock.timers.tick(LOCK_MS);

      flight.sweepExpiredLocks();

      assert.equal(flight.isSoldOut, false);
    });
  });

  it('las métricas de ocupación cuentan cada estado', () => {
    const flight = buildFlight({ seats: ['1A', '1B', '1C', '1D'] });
    flight.lockSeat('1A', CLIENT_A, LOCK_MS);
    flight.lockSeat('1B', CLIENT_A, LOCK_MS);
    flight.confirmSeat('1B', CLIENT_A);

    assert.deepEqual(flight.getOccupancyMetrics(), { total: 4, available: 2, locked: 1, reserved: 1 });
  });
});
