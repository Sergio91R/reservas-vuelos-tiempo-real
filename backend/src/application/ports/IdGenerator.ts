export interface IdGenerator {
  generateId(): string;
  /** Código corto único para el boleto, ej. "RES-7F3K9A". */
  generateReservationCode(): string;
}
