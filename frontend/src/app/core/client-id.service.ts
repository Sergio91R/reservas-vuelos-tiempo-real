import { Injectable } from '@angular/core';

const STORAGE_KEY = 'reservas.clientId';

/**
 * Identificador estable del cliente, enviado en el header X-Client-Id.
 *
 * Se guarda en sessionStorage (no en localStorage) a propósito:
 *  - sobrevive a recargar la pestaña -> el usuario recupera sus asientos
 *    bloqueados (myLockedSeatIds);
 *  - cada pestaña es un cliente distinto -> en la demo con dos pestañas,
 *    cada una ve los bloqueos de la otra como "de otro usuario". Con
 *    localStorage, ambas pestañas serían el mismo cliente.
 */
@Injectable({ providedIn: 'root' })
export class ClientIdService {
  readonly clientId: string = this.loadOrCreate();

  private loadOrCreate(): string {
    const existing = sessionStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    sessionStorage.setItem(STORAGE_KEY, created);
    return created;
  }
}
