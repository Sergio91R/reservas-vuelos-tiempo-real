import { InjectionToken } from '@angular/core';

/**
 * URL del backend. REST y Socket.io comparten el mismo puerto, así que una
 * sola URL alcanza. Se inyecta como token para poder cambiarla en tests o
 * por entorno sin tocar los servicios.
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => 'http://localhost:3000',
});

/** Igual que en el backend: máximo de asientos por compra. */
export const MAX_SEATS_PER_RESERVATION = 6;
