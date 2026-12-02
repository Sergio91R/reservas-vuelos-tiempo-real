/** Duración por defecto del bloqueo temporal de un asiento: 5 minutos. */
export const DEFAULT_SEAT_LOCK_DURATION_MS = 5 * 60 * 1000;

/** Cada cuánto se revisan locks vencidos en todos los vuelos. */
export const DEFAULT_LOCK_SWEEP_INTERVAL_MS = 10 * 1000;

/**
 * Zona horaria en la que se interpreta el filtro "fecha" de la búsqueda.
 * Sin esto, un vuelo que sale a las 20:00 en Bogotá (01:00 UTC del día
 * siguiente) aparecería en la fecha equivocada.
 */
export const APP_TIMEZONE = 'America/Bogota';
