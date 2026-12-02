import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import type { FlightStatusDto, FlightSummaryDto, UpdateFlightStatusRequestDto } from '@shared/contracts';
import { formatDelay, formatTime } from '../../core/format';

const DELAY_PRESETS = [15, 30, 45, 60, 90, 120];
const MAX_DELAY_MINUTES = 24 * 60;
const MAX_REASON_LENGTH = 200;

/**
 * Diálogo de la aerolínea para cambiar el estado de un vuelo (HU1/HU4).
 *  - Retraso: minutos totales respecto a la hora programada; muestra la nueva hora.
 *  - Cancelación: motivo opcional y aviso de que es definitiva y libera los
 *    asientos que se están comprando.
 * Solo arma la petición; quien lo usa la envía al backend.
 */
@Component({
  selector: 'app-flight-status-dialog',
  template: `
    <div class="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4" (click)="cancel.emit()">
      <div role="dialog" aria-modal="true" aria-labelledby="status-dialog-title"
           class="w-full max-w-md rounded-xl bg-white p-5 shadow-xl" (click)="$event.stopPropagation()">
        <h2 id="status-dialog-title" class="text-lg font-semibold">Cambiar estado · {{ flight().flightNumber }}</h2>
        <p class="mb-4 text-sm text-slate-500">
          {{ flight().origin }} → {{ flight().destination }} · salida programada {{ time(flight().scheduledDepartureTime) }}
        </p>

        <fieldset class="mb-4 grid grid-cols-3 gap-2 text-sm">
          <legend class="sr-only">Nuevo estado</legend>
          @for (option of options; track option.value) {
            <label class="flex cursor-pointer items-center justify-center rounded-md px-2 py-2 ring-1"
                   [class]="choice() === option.value ? option.active : 'ring-slate-300 hover:bg-slate-50'">
              <input type="radio" name="status" class="sr-only" [value]="option.value"
                     [checked]="choice() === option.value" (change)="choice.set(option.value)" />
              {{ option.label }}
            </label>
          }
        </fieldset>

        @switch (choice()) {
          @case ('SCHEDULED') {
            <p class="text-sm text-slate-600">
              @if (flight().status === 'DELAYED') {
                Se quita el retraso de {{ delayText(flight().delayMinutes) }}: el vuelo vuelve a salir a las
                {{ time(flight().scheduledDepartureTime) }}.
              } @else {
                El vuelo ya está a tiempo.
              }
            </p>
          }
          @case ('DELAYED') {
            <p class="mb-2 text-sm font-medium">Retraso total</p>
            <div class="mb-3 flex flex-wrap gap-1.5">
              @for (minutes of presets; track minutes) {
                <button type="button" (click)="delayMinutes.set(minutes)"
                        class="rounded-md px-2.5 py-1 text-sm ring-1"
                        [class]="delayMinutes() === minutes ? 'bg-amber-50 ring-amber-500 font-semibold' : 'ring-slate-300 hover:bg-slate-50'">
                  {{ delayText(minutes) }}
                </button>
              }
            </div>
            <label class="mb-3 block text-sm">
              Otro (minutos)
              <input type="number" min="1" [max]="maxDelay" step="1" [value]="delayMinutes()"
                     (input)="delayMinutes.set(toNumber($event))"
                     class="mt-1 w-28 rounded-md px-2 py-1 ring-1 ring-slate-300" />
            </label>
            @if (validDelay()) {
              <p class="text-sm text-slate-600">
                Nueva salida: <strong>{{ newDepartureText() }}</strong> (programada {{ time(flight().scheduledDepartureTime) }}).
                Es el retraso total, no se suma al anterior.
              </p>
            } @else {
              <p class="text-sm text-red-700">Indica un número entero de minutos entre 1 y {{ maxDelay }}.</p>
            }
          }
          @case ('CANCELLED') {
            <label class="mb-3 block text-sm">
              Motivo (opcional, lo verán los pasajeros)
              <input type="text" [maxLength]="maxReason" [value]="reason()" (input)="reason.set(toText($event))"
                     placeholder="Ej.: condiciones climáticas"
                     class="mt-1 w-full rounded-md px-2 py-1 ring-1 ring-slate-300" />
            </label>
            <div class="rounded-md bg-red-50 p-3 text-sm text-red-800">
              <p class="font-semibold">La cancelación es definitiva.</p>
              <ul class="mt-1 list-disc pl-5">
                @if (flight().occupancy.locked > 0) {
                  <li>Se liberan {{ flight().occupancy.locked }} asiento(s) que otros usuarios están comprando.</li>
                }
                <li>Nadie podrá seleccionar ni comprar asientos de este vuelo.</li>
                <li>Las {{ flight().occupancy.reserved }} reserva(s) ya pagada(s) se conservan.</li>
              </ul>
            </div>
          }
        }

        <div class="mt-5 flex justify-end gap-2 text-sm">
          <button type="button" (click)="cancel.emit()" class="rounded-md px-3 py-1.5 ring-1 ring-slate-300 hover:bg-slate-50">Volver</button>
          <button type="button" (click)="submit()" [disabled]="!canSubmit() || busy()"
                  class="rounded-md px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                  [class]="choice() === 'CANCELLED' ? 'bg-red-600 hover:bg-red-700' : 'bg-slate-900 hover:bg-slate-700'">
            {{ choice() === 'CANCELLED' ? 'Cancelar vuelo' : 'Guardar' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class FlightStatusDialog implements OnInit {
  readonly flight = input.required<FlightSummaryDto>();
  readonly busy = input(false);
  readonly confirm = output<UpdateFlightStatusRequestDto>();
  readonly cancel = output<void>();

  protected readonly presets = DELAY_PRESETS;
  protected readonly maxDelay = MAX_DELAY_MINUTES;
  protected readonly maxReason = MAX_REASON_LENGTH;
  protected readonly options: { value: FlightStatusDto; label: string; active: string }[] = [
    { value: 'SCHEDULED', label: 'A tiempo', active: 'bg-emerald-50 ring-emerald-500 font-semibold' },
    { value: 'DELAYED', label: 'Retrasado', active: 'bg-amber-50 ring-amber-500 font-semibold' },
    { value: 'CANCELLED', label: 'Cancelado', active: 'bg-red-50 ring-red-500 font-semibold text-red-700' },
  ];

  protected readonly choice = signal<FlightStatusDto>('DELAYED');
  protected readonly delayMinutes = signal(30);
  protected readonly reason = signal('');

  protected readonly validDelay = computed(() => {
    const m = this.delayMinutes();
    return Number.isInteger(m) && m >= 1 && m <= MAX_DELAY_MINUTES;
  });

  protected readonly newDepartureText = computed(() => {
    const scheduled = new Date(this.flight().scheduledDepartureTime).getTime();
    return formatTime(new Date(scheduled + this.delayMinutes() * 60_000).toISOString());
  });

  /** No se guarda un cambio que no cambia nada (mismo estado y mismos minutos). */
  protected readonly canSubmit = computed(() => {
    const flight = this.flight();
    switch (this.choice()) {
      case 'SCHEDULED':
        return flight.status !== 'SCHEDULED';
      case 'DELAYED':
        return this.validDelay() && !(flight.status === 'DELAYED' && flight.delayMinutes === this.delayMinutes());
      case 'CANCELLED':
        return true;
    }
  });

  ngOnInit(): void {
    // Si ya está retrasado, el diálogo arranca con sus minutos actuales.
    if (this.flight().status === 'DELAYED') this.delayMinutes.set(this.flight().delayMinutes);
  }

  protected submit(): void {
    if (!this.canSubmit()) return;
    switch (this.choice()) {
      case 'SCHEDULED':
        return this.confirm.emit({ status: 'SCHEDULED' });
      case 'DELAYED':
        return this.confirm.emit({ status: 'DELAYED', delayMinutes: this.delayMinutes() });
      case 'CANCELLED': {
        const reason = this.reason().trim();
        return this.confirm.emit({ status: 'CANCELLED', ...(reason && { reason }) });
      }
    }
  }

  protected time = formatTime;
  protected delayText = formatDelay;
  protected toNumber = (e: Event): number => Number((e.target as HTMLInputElement).value);
  protected toText = (e: Event): string => (e.target as HTMLInputElement).value;
}
