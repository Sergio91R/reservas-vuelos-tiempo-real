import { Component, computed, input } from '@angular/core';
import type { FlightStatusDto } from '@shared/contracts';
import { formatDelay } from '../core/format';

interface Badge {
  label: string;
  classes: string;
}

/**
 * Badge(s) de estado del vuelo (HU1). Estado operacional y "agotado" son
 * independientes: un vuelo retrasado y lleno muestra "Retrasado" + "Agotado".
 * Si está cancelado, solo eso importa.
 */
@Component({
  selector: 'app-flight-status-badge',
  template: `
    <span class="inline-flex flex-wrap gap-1.5">
      @for (badge of badges(); track badge.label) {
        <span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset {{ badge.classes }}">
          {{ badge.label }}
        </span>
      }
    </span>
  `,
})
export class FlightStatusBadge {
  readonly status = input.required<FlightStatusDto>();
  readonly soldOut = input(false);
  readonly delayMinutes = input(0);

  protected readonly badges = computed<Badge[]>(() => {
    const status = this.status();
    if (status === 'CANCELLED') return [{ label: 'Cancelado', classes: 'bg-red-50 text-red-700 ring-red-600/20' }];

    const badges: Badge[] = [
      status === 'DELAYED'
        ? { label: this.delayMinutes() > 0 ? `Retrasado ${formatDelay(this.delayMinutes())}` : 'Retrasado', classes: 'bg-amber-50 text-amber-800 ring-amber-600/30' }
        : { label: 'A tiempo', classes: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
    ];
    if (this.soldOut()) badges.push({ label: 'Agotado', classes: 'bg-slate-800 text-white ring-slate-800' });
    return badges;
  });
}
