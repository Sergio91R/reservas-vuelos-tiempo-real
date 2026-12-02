import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Seat } from '../../src/domain/Seat';
import { SeatNotAvailableError, InvalidLockOwnerError } from '../../src/shared/errors/SeatErrors';
import { buildSeat, CLIENT_A, CLIENT_B, LOCK_MS } from '../helpers';

describe('Seat', () => {
  let seat: Seat;

  beforeEach(() => {
    // Reloj controlado: las pruebas de vencimiento no dependen del tiempo real.
    mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T12:00:00Z') });
    seat = buildSeat('5A');
  });

  afterEach(() => mock.timers.reset());

  describe('bloqueo', () => {
    it('un asiento disponible se bloquea para el cliente que lo pide', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      assert.equal(seat.status, 'LOCKED');
      assert.equal(seat.lockedBy, CLIENT_A);
      assert.equal(seat.lockExpiresAt?.getTime(), Date.now() + LOCK_MS);
    });

    it('otro cliente no puede bloquear un asiento ya bloqueado (double booking)', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      assert.throws(() => seat.lock(CLIENT_B, LOCK_MS), SeatNotAvailableError);
      assert.equal(seat.lockedBy, CLIENT_A);
    });

    it('el mismo cliente puede volver a bloquearlo y se renueva el tiempo', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      mock.timers.tick(60_000);

      seat.lock(CLIENT_A, LOCK_MS);

      assert.equal(seat.lockExpiresAt?.getTime(), Date.now() + LOCK_MS);
    });

    it('un asiento reservado no se puede bloquear, ni siquiera por quien lo compró', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      seat.confirmReservation(CLIENT_A);

      assert.throws(() => seat.lock(CLIENT_A, LOCK_MS), SeatNotAvailableError);
      assert.throws(() => seat.lock(CLIENT_B, LOCK_MS), SeatNotAvailableError);
    });
  });

  describe('vencimiento', () => {
    it('al vencer, el bloqueo se VE disponible de inmediato sin mutar el asiento', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      mock.timers.tick(LOCK_MS);

      assert.equal(seat.status, 'AVAILABLE');
      assert.equal(seat.lockedBy, null);
      assert.equal(seat.lockExpiresAt, null);
    });

    it('un milisegundo antes de vencer sigue bloqueado', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      mock.timers.tick(LOCK_MS - 1);

      assert.equal(seat.status, 'LOCKED');
    });

    it('releaseIfExpired libera solo una vez: la primera llamada devuelve el cambio, la segunda nada', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      mock.timers.tick(LOCK_MS);

      const released = seat.releaseIfExpired();
      assert.equal(released?.status, 'AVAILABLE');
      assert.equal(seat.releaseIfExpired(), null);
    });

    it('releaseIfExpired no toca un bloqueo vigente', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      assert.equal(seat.releaseIfExpired(), null);
      assert.equal(seat.status, 'LOCKED');
    });

    it('otro cliente puede tomar un asiento cuyo bloqueo venció aunque el barrido no haya pasado', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      mock.timers.tick(LOCK_MS);

      seat.lock(CLIENT_B, LOCK_MS);

      assert.equal(seat.lockedBy, CLIENT_B);
      // El barrido posterior no debe liberar el bloqueo nuevo de B.
      assert.equal(seat.releaseIfExpired(), null);
    });
  });

  describe('liberación manual', () => {
    it('el dueño libera su bloqueo', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      seat.release(CLIENT_A);

      assert.equal(seat.status, 'AVAILABLE');
    });

    it('otro cliente no puede liberar un bloqueo ajeno vigente', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      assert.throws(() => seat.release(CLIENT_B), InvalidLockOwnerError);
      assert.equal(seat.lockedBy, CLIENT_A);
    });

    it('liberar un asiento reservado no lo vuelve disponible', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      seat.confirmReservation(CLIENT_A);

      seat.release(CLIENT_A);

      assert.equal(seat.status, 'RESERVED');
    });

    it('informa si la liberación cambió algo (para no notificar en vano)', () => {
      assert.equal(seat.release(CLIENT_A), false, 'asiento disponible: nada que liberar');

      seat.lock(CLIENT_A, LOCK_MS);
      assert.equal(seat.release(CLIENT_A), true);
    });
  });

  describe('confirmación', () => {
    it('el dueño del bloqueo vigente confirma y el asiento queda reservado', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      seat.confirmReservation(CLIENT_A);

      assert.equal(seat.status, 'RESERVED');
      assert.equal(seat.lockedBy, null);
    });

    it('no se confirma sin bloqueo previo', () => {
      assert.throws(() => seat.confirmReservation(CLIENT_A), SeatNotAvailableError);
    });

    it('otro cliente no puede confirmar un bloqueo ajeno', () => {
      seat.lock(CLIENT_A, LOCK_MS);

      assert.throws(() => seat.confirmReservation(CLIENT_B), SeatNotAvailableError);
    });

    it('no se confirma con el bloqueo vencido', () => {
      seat.lock(CLIENT_A, LOCK_MS);
      mock.timers.tick(LOCK_MS);

      assert.throws(() => seat.confirmReservation(CLIENT_A), SeatNotAvailableError);
    });
  });
});
