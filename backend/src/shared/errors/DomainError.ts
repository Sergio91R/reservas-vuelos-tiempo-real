/**
 * Clase base para todos los errores de dominio/negocio.
 * Permite distinguirlos de errores inesperados (bugs, fallos de red) en las
 * capas superiores (controllers/gateway) para responder con el código HTTP
 * o evento de socket adecuado.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
