import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { createApp } from '../../src/infrastructure/http/app';
import { AdminAuthService } from '../../src/infrastructure/http/auth/AdminAuthService';
import { AdminController } from '../../src/infrastructure/http/controllers/AdminController';
import { FlightController } from '../../src/infrastructure/http/controllers/FlightController';
import { ReservationController } from '../../src/infrastructure/http/controllers/ReservationController';
import {
  ConfirmReservationUseCase,
  GetFlightOccupancyUseCase,
  GetFlightUseCase,
  LockSeatUseCase,
  ReleaseSeatUseCase,
  SearchFlightsUseCase,
  UpdateFlightStatusUseCase,
} from '../../src/application/use-cases';
import { buildScenario, FLIGHT_ID, LOCK_MS } from '../helpers';

/**
 * Prueba de integración HTTP: la app de Express real (rutas, middleware,
 * manejo de errores) en un puerto temporal, con repositorios en memoria y un
 * publicador de eventos de prueba en lugar de Socket.io.
 */
describe('API de administrador (HU4)', () => {
  let server: Server;
  let base: string;
  const s = buildScenario();

  before(async () => {
    const searchFlights = new SearchFlightsUseCase(s.flightRepository);
    const getFlight = new GetFlightUseCase(s.flightRepository);
    const adminAuth = new AdminAuthService({ username: 'admin', password: 's3creta' }, 60_000);
    const app = createApp({
      corsOrigin: 'http://localhost:4200',
      adminAuth,
      flightController: new FlightController(searchFlights, getFlight),
      reservationController: new ReservationController(
        new LockSeatUseCase(s.flightRepository, s.publisher, LOCK_MS),
        new ReleaseSeatUseCase(s.flightRepository, s.publisher),
        new ConfirmReservationUseCase(s.flightRepository, s.reservationRepository, s.publisher, s.idGenerator),
        getFlight,
      ),
      adminController: new AdminController(
        adminAuth,
        searchFlights,
        new GetFlightOccupancyUseCase(s.flightRepository),
        new UpdateFlightStatusUseCase(s.flightRepository, s.publisher),
      ),
    });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
  });

  after(() => server.close());

  const call = async (method: string, path: string, opts: { token?: string; body?: unknown } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(opts.token && { Authorization: `Bearer ${opts.token}` }),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  const login = async () => (await call('POST', '/admin/session', { body: { username: 'admin', password: 's3creta' } })).body.token as string;

  it('sin sesión, el dashboard y las acciones de la aerolínea responden 401', async () => {
    for (const [method, path] of [
      ['GET', '/admin/flights'],
      ['GET', `/admin/flights/${FLIGHT_ID}/occupancy`],
      ['PATCH', `/admin/flights/${FLIGHT_ID}/status`],
      ['GET', '/admin/session'],
    ]) {
      const res = await call(method, path, { body: method === 'PATCH' ? { status: 'CANCELLED' } : undefined });
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal(res.body.error.code, 'ADMIN_AUTH_REQUIRED');
    }
    assert.equal(s.flightRepository.findById(FLIGHT_ID)!.status, 'SCHEDULED', 'nadie sin sesión pudo cancelar el vuelo');
  });

  it('un token inventado también responde 401', async () => {
    const res = await call('GET', '/admin/flights', { token: 'inventado' });
    assert.equal(res.status, 401);
  });

  it('credenciales incorrectas: 401 INVALID_CREDENTIALS; cuerpo incompleto: 400', async () => {
    const bad = await call('POST', '/admin/session', { body: { username: 'admin', password: 'nop' } });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS');

    const incomplete = await call('POST', '/admin/session', { body: { username: 'admin' } });
    assert.equal(incomplete.status, 400);
  });

  it('el administrador ve el dashboard y puede retrasar un vuelo', async () => {
    const token = await login();

    const flights = await call('GET', '/admin/flights', { token });
    assert.equal(flights.status, 200);
    assert.equal(flights.body[0].occupancy.total, 3);

    const occupancy = await call('GET', `/admin/flights/${FLIGHT_ID}/occupancy`, { token });
    assert.deepEqual(occupancy.body, { total: 3, available: 3, locked: 0, reserved: 0 });

    s.publisher.clear();
    const updated = await call('PATCH', `/admin/flights/${FLIGHT_ID}/status`, { token, body: { status: 'DELAYED', delayMinutes: 30 } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.status, 'DELAYED');
    assert.equal(updated.body.delayMinutes, 30);
    assert.deepEqual(s.publisher.types(), ['flight.statusChanged']);
  });

  it('después de cerrar sesión, el mismo token ya no sirve', async () => {
    const token = await login();
    assert.equal((await call('GET', '/admin/session', { token })).status, 200);

    assert.equal((await call('DELETE', '/admin/session', { token })).status, 204);

    assert.equal((await call('GET', '/admin/flights', { token })).status, 401);
  });

  it('el endpoint público anterior para cambiar el estado ya no existe', async () => {
    const res = await call('PATCH', `/flights/${FLIGHT_ID}/status`, { body: { status: 'CANCELLED' } });
    assert.equal(res.status, 404);
  });

  it('los pasajeros siguen buscando vuelos sin sesión', async () => {
    const res = await call('GET', '/flights');
    assert.equal(res.status, 200);
  });
});
