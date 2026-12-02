import { Request, RequestHandler } from 'express';
import { AdminAuthService, AdminSession } from './AdminAuthService';

/** 401: falta la sesión de administrador, venció o las credenciales no son válidas. */
export class AuthenticationError extends Error {
  constructor(
    readonly code: 'ADMIN_AUTH_REQUIRED' | 'INVALID_CREDENTIALS',
    message: string,
  ) {
    super(message);
  }
}

/** Extrae el token de `Authorization: Bearer <token>`. */
export function bearerToken(req: Request): string | undefined {
  const match = /^Bearer\s+(\S+)$/i.exec(req.get('Authorization') ?? '');
  return match?.[1];
}

/** Sesión del administrador que hizo la petición (la deja `requireAdmin`). */
export function adminSessionOf(req: Request): AdminSession {
  return (req as Request & { adminSession: AdminSession }).adminSession;
}

/**
 * Middleware que protege las rutas de administrador. La protección vive en
 * el backend: ocultar el dashboard en el frontend no basta, cualquiera
 * podría llamar a la API directamente.
 */
export function requireAdmin(auth: AdminAuthService): RequestHandler {
  return (req, _res, next) => {
    const token = bearerToken(req);
    const session = token ? auth.verify(token) : null;
    if (!session) {
      throw new AuthenticationError('ADMIN_AUTH_REQUIRED', 'Necesitas iniciar sesión como administrador.');
    }
    (req as Request & { adminSession: AdminSession }).adminSession = session;
    next();
  };
}
