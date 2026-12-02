import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * Reloj sincronizado con el servidor.
 *
 * El vencimiento de un bloqueo lo decide el SERVIDOR (`lockExpiresAt`). Si
 * el front comparara esa fecha con `Date.now()`, un PC con el reloj
 * adelantado 2 minutos mostraría el asiento vencido 2 minutos antes de
 * tiempo. Por eso cada respuesta trae `serverNow` y aquí guardamos el
 * desfase: `ahora del servidor ≈ Date.now() + offset`.
 *
 * `now` es una signal que se actualiza cada segundo: cualquier cuenta
 * regresiva que la lea se re-renderiza sola.
 */
@Injectable({ providedIn: 'root' })
export class ServerClockService {
  private offsetMs = 0;
  readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(this.serverNow()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Llamar con el `serverNow` de cada respuesta del backend. */
  sync(serverNowIso: string): void {
    const serverMs = Date.parse(serverNowIso);
    if (Number.isNaN(serverMs)) return;
    this.offsetMs = serverMs - Date.now();
    this.now.set(this.serverNow());
  }

  serverNow(): number {
    return Date.now() + this.offsetMs;
  }
}
