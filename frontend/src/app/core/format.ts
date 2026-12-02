/** Los vuelos son nacionales: horas siempre en hora de Colombia, sin importar dónde esté el navegador. */
const TIME_ZONE = 'America/Bogota';

const timeFormat = new Intl.DateTimeFormat('es-CO', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false });
const dateFormat = new Intl.DateTimeFormat('es-CO', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' });
const priceFormat = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const isoDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export const formatTime = (iso: string): string => timeFormat.format(new Date(iso));
export const formatDate = (iso: string): string => dateFormat.format(new Date(iso));
export const formatPrice = (value: number): string => priceFormat.format(value);

/** Fecha de hoy en Bogotá como yyyy-mm-dd (para el filtro de fecha). */
export const todayIsoDate = (): string => isoDateFormat.format(new Date());

/** 272000 ms -> "04:32" */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Duración legible de un bloqueo: 300000 -> "5 min", 30000 -> "30 s", 90000 -> "1 min 30 s". */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

/** Retraso legible: 45 -> "45 min", 90 -> "1 h 30 min", 120 -> "2 h". */
export function formatDelay(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export const AIRPORTS: Record<string, string> = {
  BOG: 'Bogotá',
  MDE: 'Medellín',
  CTG: 'Cartagena',
  CLO: 'Cali',
};

export const airportName = (code: string): string => AIRPORTS[code] ?? code;
