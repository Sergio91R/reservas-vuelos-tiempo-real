import { Component, computed, inject } from '@angular/core';
import { SocketService } from '../core/socket.service';

/** Estado de la conexión en tiempo real, siempre visible en el encabezado. */
@Component({
  selector: 'app-connection-indicator',
  template: `
    <span class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium" role="status" aria-live="polite">
      <span class="relative flex size-2.5">
        @if (view().pulse) {
          <span class="absolute inline-flex size-full animate-ping rounded-full opacity-75 {{ view().dot }}"></span>
        }
        <span class="relative inline-flex size-2.5 rounded-full {{ view().dot }}"></span>
      </span>
      {{ view().label }}
    </span>
  `,
})
export class ConnectionIndicator {
  private readonly status = inject(SocketService).status;

  protected readonly view = computed(() => {
    switch (this.status()) {
      case 'connected':
        return { label: 'Conectado', dot: 'bg-emerald-400', pulse: false };
      case 'reconnecting':
        return { label: 'Reconectando…', dot: 'bg-amber-400', pulse: true };
      default:
        return { label: 'Conectando…', dot: 'bg-slate-300', pulse: true };
    }
  });
}
