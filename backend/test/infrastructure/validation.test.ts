import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SEATS_PER_RESERVATION,
  parseConfirmReservation,
  parseSearchQuery,
  parseUpdateFlightStatus,
  RequestValidationError,
} from '../../src/infrastructure/http/validation';

const validBody = () => ({
  seatIds: ['1A'],
  passenger: { fullName: 'Ana Pérez', email: 'ana@example.com' },
  payment: { cardHolder: 'ANA PEREZ', cardNumber: '4242-4242-4242-4242' },
});

describe('Validación de peticiones HTTP', () => {
  describe('confirmar reserva', () => {
    it('acepta una petición válida y normaliza la tarjeta a solo dígitos', () => {
      assert.equal(parseConfirmReservation(validBody()).payment.cardNumber, '4242424242424242');
    });

    it('rechaza asientos repetidos', () => {
      assert.throws(() => parseConfirmReservation({ ...validBody(), seatIds: ['1A', '1A'] }), RequestValidationError);
    });

    it(`rechaza más de ${MAX_SEATS_PER_RESERVATION} asientos`, () => {
      const seatIds = Array.from({ length: MAX_SEATS_PER_RESERVATION + 1 }, (_, i) => `${i + 1}A`);
      assert.throws(() => parseConfirmReservation({ ...validBody(), seatIds }), RequestValidationError);
    });

    it('rechaza correo y tarjeta inválidos', () => {
      const body = validBody();
      assert.throws(() => parseConfirmReservation({ ...body, passenger: { ...body.passenger, email: 'ana@' } }), RequestValidationError);
      assert.throws(() => parseConfirmReservation({ ...body, payment: { ...body.payment, cardNumber: '4242abcd42424242' } }), RequestValidationError);
    });

    it('rechaza un cuerpo que no es un objeto', () => {
      assert.throws(() => parseConfirmReservation(null), RequestValidationError);
      assert.throws(() => parseConfirmReservation([]), RequestValidationError);
    });
  });

  describe('búsqueda', () => {
    it('acepta filtros vacíos y rechaza formatos inválidos', () => {
      assert.deepEqual(parseSearchQuery({}), { origin: undefined, destination: undefined, date: undefined });
      assert.throws(() => parseSearchQuery({ origin: 'BOGOTA' }), RequestValidationError);
      assert.throws(() => parseSearchQuery({ date: '10/12/2026' }), RequestValidationError);
      assert.throws(() => parseSearchQuery({ origin: ['BOG', 'MDE'] }), RequestValidationError);
    });
  });

  describe('estado del vuelo', () => {
    it('"agotado" no se puede asignar a mano: se deriva de la ocupación', () => {
      assert.throws(() => parseUpdateFlightStatus({ status: 'SOLD_OUT' }), RequestValidationError);
      assert.deepEqual(parseUpdateFlightStatus({ status: 'DELAYED', delayMinutes: 45 }), { status: 'DELAYED', delayMinutes: 45 });
    });

    it('un retraso exige los minutos; la cancelación acepta un motivo opcional', () => {
      assert.throws(() => parseUpdateFlightStatus({ status: 'DELAYED' }), RequestValidationError);
      assert.throws(() => parseUpdateFlightStatus({ status: 'DELAYED', delayMinutes: 'mucho' }), RequestValidationError);
      assert.deepEqual(parseUpdateFlightStatus({ status: 'CANCELLED', reason: '  Mal tiempo ' }), { status: 'CANCELLED', reason: 'Mal tiempo' });
      assert.deepEqual(parseUpdateFlightStatus({ status: 'CANCELLED' }), { status: 'CANCELLED', reason: undefined });
      assert.throws(() => parseUpdateFlightStatus({ status: 'CANCELLED', reason: 'x'.repeat(201) }), RequestValidationError);
    });
  });
});
