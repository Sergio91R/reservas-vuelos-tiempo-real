import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AdminAuthService } from '../../src/infrastructure/http/auth/AdminAuthService';

const CREDENTIALS = { username: 'admin', password: 's3creta' };
const TTL = 60_000;

describe('AdminAuthService (HU4)', () => {
  it('con las credenciales correctas entrega una sesión con token aleatorio', () => {
    const auth = new AdminAuthService(CREDENTIALS, TTL);

    const a = auth.login('admin', 's3creta');
    const b = auth.login('admin', 's3creta');

    assert.ok(a && b);
    assert.ok(a.token.length >= 40);
    assert.notEqual(a.token, b.token);
    assert.equal(auth.verify(a.token)?.username, 'admin');
  });

  it('rechaza usuario o contraseña incorrectos', () => {
    const auth = new AdminAuthService(CREDENTIALS, TTL);

    assert.equal(auth.login('admin', 'otra'), null);
    assert.equal(auth.login('root', 's3creta'), null);
    assert.equal(auth.login('', ''), null);
  });

  it('un token inventado no es válido', () => {
    const auth = new AdminAuthService(CREDENTIALS, TTL);
    assert.equal(auth.verify('token-inventado'), null);
  });

  it('la sesión vence', () => {
    let now = 1_000_000;
    const auth = new AdminAuthService(CREDENTIALS, TTL, () => now);
    const session = auth.login('admin', 's3creta')!;

    now += TTL - 1;
    assert.ok(auth.verify(session.token), 'un milisegundo antes sigue vigente');
    now += 1;
    assert.equal(auth.verify(session.token), null);
  });

  it('cerrar sesión invalida el token de inmediato', () => {
    const auth = new AdminAuthService(CREDENTIALS, TTL);
    const session = auth.login('admin', 's3creta')!;

    auth.logout(session.token);

    assert.equal(auth.verify(session.token), null);
  });
});
