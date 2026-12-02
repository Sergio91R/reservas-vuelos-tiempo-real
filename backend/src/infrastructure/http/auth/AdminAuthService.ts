import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export interface AdminCredentials {
  username: string;
  password: string;
}

export interface AdminSession {
  token: string;
  username: string;
  expiresAt: Date;
}

/** Compara en tiempo constante: no revela por el tiempo de respuesta cuántos caracteres acertó un atacante. */
function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Sesiones de administrador (HU4: el dashboard es solo para administradores).
 *
 * Es un asunto de la entrada HTTP, no del negocio de vuelos, por eso vive
 * en infraestructura y no en el dominio. Para el prototipo hay un único
 * administrador cuyas credenciales vienen de variables de entorno; el token
 * es opaco y aleatorio (32 bytes de `crypto`), y las sesiones se guardan en
 * memoria, así que cerrar sesión lo invalida de inmediato. En producción
 * esto se reemplazaría por un proveedor de identidad (OIDC) con roles.
 */
export class AdminAuthService {
  private readonly sessions = new Map<string, AdminSession>();

  constructor(
    private readonly credentials: AdminCredentials,
    private readonly sessionTtlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Devuelve una sesión nueva, o null si las credenciales no coinciden. */
  login(username: string, password: string): AdminSession | null {
    // Se evalúan ambas comparaciones siempre (sin cortocircuito) para no
    // revelar por tiempo si el usuario existe.
    const userOk = safeEqual(username, this.credentials.username);
    const passOk = safeEqual(password, this.credentials.password);
    if (!(userOk && passOk)) return null;

    this.purgeExpired();
    const session: AdminSession = {
      token: randomBytes(32).toString('base64url'),
      username: this.credentials.username,
      expiresAt: new Date(this.now() + this.sessionTtlMs),
    };
    this.sessions.set(session.token, session);
    return session;
  }

  /** Sesión vigente para el token, o null si no existe o ya venció. */
  verify(token: string): AdminSession | null {
    const session = this.sessions.get(token);
    if (!session) return null;
    if (session.expiresAt.getTime() <= this.now()) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }

  logout(token: string): void {
    this.sessions.delete(token);
  }

  private purgeExpired(): void {
    const now = this.now();
    for (const [token, session] of this.sessions) {
      if (session.expiresAt.getTime() <= now) this.sessions.delete(token);
    }
  }
}
