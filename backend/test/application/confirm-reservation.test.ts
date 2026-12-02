import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { ConfirmReservationUseCase, LockSeatUseCase } from '../../src/application/use-cases';
import { SeatNotAvailableError, SeatNotFoundError } from '../../src/shared/errors/SeatErrors';
import { FlightNotBookableError } from '../../src/shared/errors/FlightErrors';
import { NoSeatsSelectedError } from '../../src/shared/errors/ReservationErrors';
import { buildFlight, buildScenario, CLIENT_A, CLIENT_B, FLIGHT_ID, LOCK_MS, PASSENGER, PAYMENT } from '../helpers';

describe('ConfirmReservationUseCase (HU3)', () => {
  let scenario: ReturnType<typeof buildScenario>;
  let lockSeat: LockSeatUseCase;
  let confirm: ConfirmReservationUseCase;

  const lock = (seatId: string, clientId = CLIENT_A) => lockSeat.execute({ flightId: FLIGHT_ID, seatId, clientId });
  const confirmFor = (seatIds: string[], clientId = CLIENT_A) =>
    confirm.execute({ flightId: FLIGHT_ID, seatIds, clientId, passenger: PASSENGER, payment: PAYMENT });
  const statusOf = (seatId: string) => scenario.flightRepository.findById(FLIGHT_ID)!.getSeat(seatId).status;

  beforeEach(() => {
    mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T12:00:00Z') });
    scenario = buildScenario([buildFlight({ seats: ['1A', '1B', '1C', '1D'] })]);
    lockSeat = new LockSeatUseCase(scenario.flightRepository, scenario.publisher, LOCK_MS);
    confirm = new ConfirmReservationUseCase(
      scenario.flightRepository,
      scenario.reservationRepository,
      scenario.publisher,
      scenario.idGenerator,
    );
  });

  afterEach(() => mock.timers.reset());

  it('confirma los asientos bloqueados, guarda la reserva y la notifica', () => {
    lock('1A');
    lock('1B');
    scenario.publisher.clear();

    const reservation = confirmFor(['1A', '1B']);

    assert.match(reservation.reservationCode, /^RES-/);
    assert.equal(statusOf('1A'), 'RESERVED');
    assert.equal(statusOf('1B'), 'RESERVED');
    assert.ok(scenario.reservationRepository.findByCode(reservation.reservationCode));
    assert.deepEqual(scenario.publisher.types(), ['seat.reserved', 'seat.reserved', 'flight.occupancyUpdated']);
  });

  describe('todo o nada', () => {
    it('si un asiento no es del cliente, no se confirma ninguno', () => {
      lock('1A', CLIENT_A);
      lock('1B', CLIENT_B);
      scenario.publisher.clear();

      assert.throws(() => confirmFor(['1A', '1B'], CLIENT_A), SeatNotAvailableError);

      assert.equal(statusOf('1A'), 'LOCKED', '1A sigue bloqueado, no quedó comprado a medias');
      assert.equal(statusOf('1B'), 'LOCKED');
      assert.deepEqual(scenario.publisher.events, []);
      assert.deepEqual(scenario.reservationRepository.findByFlightId(FLIGHT_ID), []);
    });

    it('si un bloqueo venció mientras pagaba, no se confirma ninguno', () => {
      lock('1A');
      mock.timers.tick(60_000);
      lock('1B'); // 1B se renovó después; 1A vencerá primero
      mock.timers.tick(LOCK_MS - 60_000);

      assert.throws(() => confirmFor(['1A', '1B']), SeatNotAvailableError);
      assert.equal(statusOf('1B'), 'LOCKED');
    });

    it('un asiento inexistente rechaza toda la compra', () => {
      lock('1A');

      assert.throws(() => confirmFor(['1A', '99Z']), SeatNotFoundError);
      assert.equal(statusOf('1A'), 'LOCKED');
    });

    it('asientos repetidos en la petición no dejan la compra a medias', () => {
      lock('1A');
      lock('1B');

      // O se rechaza entera, o se confirma una sola vez cada asiento; nunca un error a mitad del commit.
      let reservation: ReturnType<typeof confirmFor> | undefined;
      try {
        reservation = confirmFor(['1A', '1A', '1B']);
      } catch {
        assert.equal(statusOf('1A'), 'LOCKED', 'si falla, 1A no puede quedar comprado');
        assert.equal(statusOf('1B'), 'LOCKED');
        return;
      }
      assert.deepEqual(reservation.seatIds, ['1A', '1B']);
      assert.equal(statusOf('1A'), 'RESERVED');
      assert.equal(statusOf('1B'), 'RESERVED');
    });
  });

  it('si el vuelo se cancela mientras el usuario paga, se rechaza la compra y su asiento ya fue liberado', () => {
    lock('1A');
    scenario.flightRepository.findById(FLIGHT_ID)!.cancel();

    assert.throws(() => confirmFor(['1A']), FlightNotBookableError);
    assert.equal(statusOf('1A'), 'AVAILABLE', 'la cancelación liberó el bloqueo');
    assert.equal(scenario.reservationRepository.findByFlightId(FLIGHT_ID).length, 0);
  });

  it('sin asientos no hay compra', () => {
    assert.throws(() => confirmFor([]), NoSeatsSelectedError);
  });

  it('un asiento ya comprado no se puede volver a comprar (double booking)', () => {
    lock('1A', CLIENT_A);
    confirmFor(['1A'], CLIENT_A);

    assert.throws(() => lock('1A', CLIENT_B), SeatNotAvailableError);
    assert.throws(() => confirmFor(['1A'], CLIENT_B), SeatNotAvailableError);
  });

  it('el vuelo se agota al bloquear el último asiento; pagarlo no repite el aviso', () => {
    for (const id of ['1A', '1B', '1C']) {
      lock(id);
      confirmFor([id]);
    }
    lock('1D');
    assert.equal(scenario.flightRepository.findById(FLIGHT_ID)!.isSoldOut, true);
    scenario.publisher.clear();

    confirmFor(['1D']);

    assert.ok(!scenario.publisher.types().includes('flight.statusChanged'));
  });
});
