/**
 * Contratos públicos (API REST + Socket.io) compartidos con el frontend.
 * REGLA: los archivos de shared/contracts NO importan nada de domain/ ni de
 * librerías; son tipos puros para que Angular pueda reutilizarlos tal cual.
 */

export type SeatStatusDto = 'AVAILABLE' | 'LOCKED' | 'RESERVED';
export type CabinClassDto = 'ECONOMY' | 'BUSINESS';

/**
 * Asiento tal como lo ve CUALQUIER cliente. Deliberadamente NO incluye
 * `lockedBy`: exponer el clientId del dueño del lock permitiría a otro
 * cliente suplantarlo para liberar o confirmar asientos ajenos.
 */
export interface SeatDto {
  id: string;
  /** Ej: "12A" */
  seatNumber: string;
  /** Fila numérica (12) y columna ("A"), para pintar el mapa sin parsear en el front. */
  row: number;
  column: string;
  cabinClass: CabinClassDto;
  status: SeatStatusDto;
  /** ISO-8601; solo presente cuando status === 'LOCKED' (para mostrar la cuenta regresiva). */
  lockExpiresAt: string | null;
}
