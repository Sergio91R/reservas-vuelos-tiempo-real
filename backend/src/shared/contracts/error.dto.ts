/** Forma única de error para REST y para los acks de socket. */
export interface ApiErrorDto {
  error: {
    /** Código estable para el front (ej. SEAT_NOT_AVAILABLE, VALIDATION_ERROR). */
    code: string;
    /** Mensaje legible, en español, apto para mostrar al usuario. */
    message: string;
  };
}
