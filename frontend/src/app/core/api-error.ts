import { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorDto } from '@shared/contracts';

/** Extrae el código de error del backend (ej. SEAT_NOT_AVAILABLE), si lo hay. */
export function apiErrorCode(err: unknown): string | undefined {
  return err instanceof HttpErrorResponse ? (err.error as ApiErrorDto | null)?.error?.code : undefined;
}

/** Mensaje listo para mostrar al usuario: el del backend o uno genérico. */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'No se pudo conectar con el servidor. ¿Está encendido el backend?';
    const message = (err.error as ApiErrorDto | null)?.error?.message;
    if (message) return message;
  }
  return 'Ocurrió un error inesperado. Intenta de nuevo.';
}
