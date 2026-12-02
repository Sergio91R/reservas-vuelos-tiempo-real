import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FlightDepartedError, FlightNotBookableError, InvalidFlightStatusChangeError } from '../../src/shared/errors/FlightErrors';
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

    it('al cancelar se liberan los asientos que se estaban comprando; los ya pagados se conservan', () => {
      const flight = buildFlight({ seats: ['1A', '1B', '1C'] });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      flight.lockSeat('1B', CLIENT_B, LOCK_MS);
      flight.confirmSeat('1B', CLIENT_B);

      const released = flight.cancel('Mal tiempo');

      assert.deepEqual(released.map((s) => s.seatNumber), ['1A']);
      assert.equal(flight.getSeat('1B').status, 'RESERVED');
      assert.equal(flight.cancellationReason, 'Mal tiempo');
      assert.throws(() => flight.confirmSeat('1A', CLIENT_A), FlightNotBookableError);
    });

    it('la cancelación es definitiva', () => {
      const flight = buildFlight();
      flight.cancel();

      assert.throws(() => flight.markOnTime(), InvalidFlightStatusChangeError);
      assert.throws(() => flight.delay(30), InvalidFlightStatusChangeError);
      assert.throws(() => flight.cancel(), InvalidFlightStatusChangeError);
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

      flight.markOnTime();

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

  describe('retraso', () => {
    it('mueve las horas estimadas de salida y llegada; la programada se conserva', () => {
      const flight = buildFlight();
      const scheduled = flight.departureTime.getTime();

      flight.delay(45);

      assert.equal(flight.status, 'DELAYED');
      assert.equal(flight.estimatedDepartureTime.getTime(), scheduled + 45 * 60_000);
      assert.equal(flight.estimatedArrivalTime.getTime(), flight.arrivalTime.getTime() + 45 * 60_000);
      assert.equal(flight.departureTime.getTime(), scheduled);
    });

    it('es el retraso total, no se acumula; volver a tiempo lo quita', () => {
      const flight = buildFlight();
      flight.delay(30);
      flight.delay(45);
      assert.equal(flight.delayMinutes, 45);

      flight.markOnTime();
      assert.equal(flight.delayMinutes, 0);
      assert.equal(flight.estimatedDepartureTime.getTime(), flight.departureTime.getTime());
    });

    it('rechaza minutos fuera de rango o no enteros', () => {
      const flight = buildFlight();
      for (const minutes of [0, -10, 1.5, 24 * 60 + 1]) {
        assert.throws(() => flight.delay(minutes), InvalidFlightStatusChangeError, String(minutes));
      }
    });
  });

  describe('salida del vuelo', () => {
    it('cuando llega la hora estimada no admite reservas ni cambios de estado', () => {
      const flight = buildFlight({ departureTime: new Date(Date.now() + 60_000) });
      assert.equal(flight.hasDeparted(), false);

      mock.timers.tick(60_000);

      assert.equal(flight.hasDeparted(), true);
      assert.throws(() => flight.lockSeat('1A', CLIENT_A, LOCK_MS), FlightDepartedError);
      assert.throws(() => flight.delay(15), FlightDepartedError);
    });

    it('closeAtDeparture libera los bloqueos una sola vez', () => {
      const flight = buildFlight({ departureTime: new Date(Date.now() + 60_000) });
      flight.lockSeat('1A', CLIENT_A, LOCK_MS);
      assert.equal(flight.closeAtDeparture(), null, 'todavía no sale');

      mock.timers.tick(60_000);

      assert.deepEqual(flight.closeAtDeparture()?.map((s) => s.seatNumber), ['1A']);
      assert.equal(flight.closeAtDeparture(), null);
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
