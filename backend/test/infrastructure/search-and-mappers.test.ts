import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryFlightRepository } from '../../src/infrastructure/persistence/InMemoryFlightRepository';
import { FlightMapper, ReservationMapper, SeatMapper } from '../../src/application/mappers';
import { buildFlight, CLIENT_A, CLIENT_B, LOCK_MS } from '../helpers';

describe('Búsqueda de vuelos (HU1)', () => {
  const repo = new InMemoryFlightRepository([
    // 20:00 en Bogotá del 10 de diciembre = 01:00 UTC del 11.
    buildFlight({ id: 'night', departureTime: new Date('2026-12-11T01:00:00Z') }),
    buildFlight({ id: 'morning', departureTime: new Date('2026-12-10T12:00:00Z') }),
    buildFlight({ id: 'other-route', origin: 'MDE', destination: 'CTG', departureTime: new Date('2026-12-10T13:00:00Z') }),
  ]);
  const ids = (criteria: Parameters<typeof repo.search>[0]) => repo.search(criteria).map((f) => f.id);

  it('filtra por fecha en la hora de Colombia, no en UTC', () => {
    assert.deepEqual(ids({ date: '2026-12-10' }), ['morning', 'other-route', 'night']);
    assert.deepEqual(ids({ date: '2026-12-11' }), []);
  });

  it('filtra por origen y destino sin importar mayúsculas ni espacios', () => {
    assert.deepEqual(ids({ origin: ' bog ', destination: 'mde' }), ['morning', 'night']);
  });

  it('ordena por hora de salida', () => {
    assert.deepEqual(ids({}), ['morning', 'other-route', 'night']);
  });
});

describe('Mappers', () => {
  it('ningún DTO de asiento expone lockedBy (nadie puede suplantar al dueño del bloqueo)', () => {
    const flight = buildFlight();
    flight.lockSeat('1A', CLIENT_A, LOCK_MS);

    const seatDto = SeatMapper.toDto(flight.getSeat('1A').toSnapshot());
    const detail = FlightMapper.toDetailDto(flight.toSnapshot(), CLIENT_B);

    assert.ok(!('lockedBy' in seatDto));
    assert.ok(!JSON.stringify(detail).includes(CLIENT_A));
  });

  it('myLockedSeatIds solo contiene los asientos de quien consulta', () => {
    const flight = buildFlight();
    flight.lockSeat('1A', CLIENT_A, LOCK_MS);
    flight.lockSeat('1B', CLIENT_B, LOCK_MS);

    assert.deepEqual(FlightMapper.toDetailDto(flight.toSnapshot(), CLIENT_A).myLockedSeatIds, ['1A']);
    assert.deepEqual(FlightMapper.toDetailDto(flight.toSnapshot()).myLockedSeatIds, []);
  });

  it('separa fila y columna del número de asiento', () => {
    const dto = SeatMapper.toDto(buildFlight({ seats: ['12C'] }).getSeat('12C').toSnapshot());
    assert.equal(dto.row, 12);
    assert.equal(dto.column, 'C');
  });

  it('del número de tarjeta solo llegan al dominio los últimos 4 dígitos', () => {
    const input = ReservationMapper.toConfirmInput('f', CLIENT_A, {
      seatIds: ['1A'],
      passenger: { fullName: ' Ana ', email: 'ana@example.com' },
      payment: { cardHolder: 'ANA', cardNumber: '4242 4242 4242 1234' },
    });

    assert.deepEqual(input.payment, { cardHolder: 'ANA', cardNumberLast4: '1234' });
    assert.ok(!JSON.stringify(input).includes('4242 4242'));
  });
});
