/** POST /api/admin/session — login del administrador (HU4). */
export interface AdminLoginRequestDto {
  username: string;
  password: string;
}

/**
 * Sesión de administrador. El token se envía en `Authorization: Bearer <token>`
 * a los endpoints bajo /api/admin. Es opaco (no un JWT): el servidor guarda
 * las sesiones y puede invalidarlas al cerrar sesión.
 */
export interface AdminSessionDto {
  token: string;
  username: string;
  expiresAt: string;
}
