import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import type { SeatDto } from '@shared/contracts';
import { SeatMapStore, SeatView } from './seat-map.store';
import { formatCountdown } from '../../core/format';

const VIEW_CLASSES: Record<SeatView, string> = {
  available: 'bg-emerald-600 text-white hover:bg-emerald-700 hover:-translate-y-0.5 cursor-pointer shadow-sm',
  mine: 'bg-blue-600 text-white ring-2 ring-blue-300 ring-offset-1 cursor-pointer shadow',
  taken: 'bg-amber-500 text-amber-950 cursor-not-allowed',
  reserved: 'bg-slate-400 text-slate-100 cursor-not-allowed',
};

const VIEW_LABELS: Record<SeatView, string> = {
  available: 'disponible',
  mine: 'seleccionado por ti',
  taken: 'bloqueado por otro usuario',
  reserved: 'ocupado',
};

/**
 * Mapa de la aeronave: filas numeradas en el pasillo, columnas A-C | D-F.
 * Clase ejecutiva (filas 1-3) con asientos más anchos: A C | D F.
 */
@Component({
  selector: 'app-seat-map',
  template: `
    <div class="mx-auto w-fit rounded-t-[9rem] rounded-b-3xl border-2 border-slate-300 bg-white px-5 pt-20 pb-6 shadow-inner sm:px-8">
      <p class="mb-6 text-center text-xs font-semibold tracking-widest text-slate-400 uppercase">Frente del avión</p>

      @for (row of store.rows(); track row.row; let first = $first) {
        @if (first && row.cabin === 'BUSINESS') {
          <p class="mb-2 text-center text-xs font-bold tracking-wide text-violet-700 uppercase">Clase ejecutiva</p>
        }
        @if (row.cabin === 'ECONOMY' && row.row === firstEconomyRow()) {
          <div class="my-4 border-t border-dashed border-slate-300"></div>
          <p class="mb-2 text-center text-xs font-bold tracking-wide text-slate-500 uppercase">Clase económica</p>
          <div class="mb-1 flex items-center gap-3 text-center text-xs font-semibold text-slate-400" aria-hidden="true">
            <div class="flex w-28 justify-center gap-1.5"><span class="w-8">A</span><span class="w-8">B</span><span class="w-8">C</span></div>
            <span class="w-6"></span>
            <div class="flex w-28 justify-center gap-1.5"><span class="w-8">D</span><span class="w-8">E</span><span class="w-8">F</span></div>
          </div>
        }

        <div class="mb-1.5 flex items-center gap-3">
          <div class="flex w-28 justify-center gap-1.5">
            @for (seat of row.left; track seat.id) {
              <ng-container *ngTemplateOutlet="seatTpl; context: { $implicit: seat, business: row.cabin === 'BUSINESS' }" />
            }
          </div>
          <span class="w-6 text-center text-xs font-semibold text-slate-400">{{ row.row }}</span>
          <div class="flex w-28 justify-center gap-1.5">
            @for (seat of row.right; track seat.id) {
              <ng-container *ngTemplateOutlet="seatTpl; context: { $implicit: seat, business: row.cabin === 'BUSINESS' }" />
            }
          </div>
        </div>
      }
    </div>

    <ng-template #seatTpl let-seat let-business="business">
      <button
        type="button"
        class="flex items-center justify-center rounded-t-lg rounded-b-sm text-[11px] font-bold transition {{ classes(seat) }}"
        [class.h-11]="business" [class.w-11]="business"
        [class.h-9]="!business" [class.w-8]="!business"
        [class.animate-pulse]="store.pending().has(seat.id)"
        [class.animate-seat-flash]="store.flash.has(seat.id)"
        [disabled]="isDisabled(seat)"
        [attr.aria-label]="'Asiento ' + seat.seatNumber + ', ' + label(seat)"
        [attr.aria-pressed]="store.viewOf(seat) === 'mine'"
        [title]="seat.seatNumber + ' · ' + label(seat)"
        (click)="store.toggle(seat)">
        {{ business ? seat.seatNumber : seat.column }}
      </button>
    </ng-template>

    <ul class="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-slate-600" aria-label="Leyenda de colores">
      <li class="flex items-center gap-2"><span class="size-4 rounded-t-md rounded-b-sm bg-emerald-600"></span> Disponible</li>
      <li class="flex items-center gap-2"><span class="size-4 rounded-t-md rounded-b-sm bg-blue-600"></span> Tu selección</li>
      <li class="flex items-center gap-2"><span class="size-4 rounded-t-md rounded-b-sm bg-amber-500"></span> Bloqueado por otro usuario</li>
      <li class="flex items-center gap-2"><span class="size-4 rounded-t-md rounded-b-sm bg-slate-400"></span> Ocupado</li>
    </ul>
  `,
  imports: [NgTemplateOutlet],
})
export class SeatMap {
  protected readonly store = inject(SeatMapStore);

  protected readonly firstEconomyRow = computed(
    () => this.store.rows().find((r) => r.cabin === 'ECONOMY')?.row ?? -1,
  );

  protected classes(seat: SeatDto): string {
    return VIEW_CLASSES[this.store.viewOf(seat)];
  }

  /** Texto del tooltip y del lector de pantalla; un bloqueo ajeno dice cuándo se libera. */
  protected label(seat: SeatDto): string {
    const view = this.store.viewOf(seat);
    const remaining = view === 'taken' ? this.store.remainingMs(seat) : null;
    return remaining === null
      ? VIEW_LABELS[view]
      : `otro usuario lo está comprando · se libera en ${formatCountdown(remaining)} si no completa la compra`;
  }

  protected isDisabled(seat: SeatDto): boolean {
    const view = this.store.viewOf(seat);
    return this.store.isClosed() || view === 'taken' || view === 'reserved';
  }
}
