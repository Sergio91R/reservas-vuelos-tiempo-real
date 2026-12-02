import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/contracts';
import { API_BASE_URL } from './api-config';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

type EventPayload<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

/**
 * Única conexión Socket.io de la app (singleton).
 *
 * - `status`: signal para el indicador "Conectado / Reconectando".
 * - `on(evento)`: Observable tipado con el contrato compartido; al
 *   desuscribirse (ej. al salir de la pantalla) se quita el listener.
 * - `reconnected$`: avisa cuando el socket VUELVE a conectarse. Mientras
 *   estuvo caído se pudieron perder eventos, así que cada pantalla vuelve a
 *   pedir su estado por REST para no quedar desincronizada.
 * - Los rooms de vuelo se re-unen solos al reconectar (el servidor olvida
 *   los rooms de un socket desconectado).
 */
@Injectable({ providedIn: 'root' })
export class SocketService {
  readonly status = signal<ConnectionStatus>('connecting');
  readonly reconnected$ = new Subject<void>();

  private readonly socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  /** flightId -> cuántas vistas lo están mirando (contador de referencias). */
  private readonly joinedFlights = new Map<string, number>();

  constructor() {
    this.socket = io(inject(API_BASE_URL), { transports: ['websocket'] });
    let connectedBefore = false;

    this.socket.on('connect', () => {
      this.status.set('connected');
      for (const flightId of this.joinedFlights.keys()) {
        this.socket.emit('flight.join', { flightId });
      }
      if (connectedBefore) this.reconnected$.next();
      connectedBefore = true;
    });
    this.socket.on('disconnect', () => this.status.set('reconnecting'));
    this.socket.on('connect_error', () => {
      if (connectedBefore) this.status.set('reconnecting');
    });

    inject(DestroyRef).onDestroy(() => this.socket.disconnect());
  }

  on<E extends keyof ServerToClientEvents>(event: E): Observable<EventPayload<E>> {
    return new Observable<EventPayload<E>>((subscriber) => {
      const handler = (payload: EventPayload<E>) => subscriber.next(payload);
      // Los genéricos de socket.io no infieren bien un evento genérico `E`.
      this.socket.on(event, handler as never);
      return () => {
        this.socket.off(event, handler as never);
      };
    });
  }

  joinFlight(flightId: string): void {
    const count = this.joinedFlights.get(flightId) ?? 0;
    this.joinedFlights.set(flightId, count + 1);
    if (count === 0 && this.socket.connected) this.socket.emit('flight.join', { flightId });
  }

  leaveFlight(flightId: string): void {
    const count = this.joinedFlights.get(flightId) ?? 0;
    if (count <= 1) {
      this.joinedFlights.delete(flightId);
      if (this.socket.connected) this.socket.emit('flight.leave', { flightId });
    } else {
      this.joinedFlights.set(flightId, count - 1);
    }
  }
}
