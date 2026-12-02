import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TicketStore } from './ticket.store';
import { airportName, formatDate, formatPrice, formatTime } from '../../core/format';

/** HU3: el boleto con el código de reserva único. */
@Component({
  selector: 'app-ticket-page',
  imports: [RouterLink],
  template: `
    @if (ticket(); as t) {
      <article class="mx-auto max-w-xl overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-slate-200">
        <header class="bg-blue-600 px-6 py-5 text-white">
          <p class="text-sm opacity-80">¡Reserva confirmada!</p>
          <p class="mt-1 text-xs tracking-widest uppercase opacity-80">Código de reserva</p>
          <p class="font-mono text-4xl font-bold tracking-wider">{{ t.reservation.reservationCode }}</p>
        </header>

        <div class="grid gap-5 p-6">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-3xl font-bold">{{ t.flight.origin }}</p>
              <p class="text-sm text-slate-500">{{ fmt.airportName(t.flight.origin) }} · {{ fmt.formatTime(t.flight.departureTime) }}</p>
            </div>
            <span class="text-2xl text-slate-400" aria-hidden="true">✈</span>
            <div class="text-right">
              <p class="text-3xl font-bold">{{ t.flight.destination }}</p>
              <p class="text-sm text-slate-500">{{ fmt.airportName(t.flight.destination) }} · {{ fmt.formatTime(t.flight.arrivalTime) }}</p>
            </div>
          </div>

          <dl class="grid grid-cols-2 gap-4 border-t border-dashed border-slate-300 pt-5 text-sm">
            <div><dt class="text-slate-500">Vuelo</dt><dd class="font-semibold">{{ t.flight.flightNumber }}</dd></div>
            <div><dt class="text-slate-500">Fecha</dt><dd class="font-semibold first-letter:uppercase">{{ fmt.formatDate(t.flight.departureTime) }}</dd></div>
            <div><dt class="text-slate-500">Pasajero</dt><dd class="font-semibold">{{ t.reservation.passenger.fullName }}</dd></div>
            <div><dt class="text-slate-500">Asientos</dt>
              <dd class="font-semibold">
                @for (seat of t.reservation.seats; track seat.id; let last = $last) { {{ seat.seatNumber }}{{ last ? '' : ', ' }} }
              </dd>
            </div>
            <div><dt class="text-slate-500">Pagado con</dt><dd class="font-semibold">Tarjeta •••• {{ t.reservation.cardNumberLast4 }}</dd></div>
            <div><dt class="text-slate-500">Total</dt><dd class="font-semibold">{{ fmt.formatPrice(t.flight.price * t.reservation.seats.length) }}</dd></div>
          </dl>

          <p class="text-xs text-slate-500">Enviamos la confirmación a {{ t.reservation.passenger.email }} (simulado).</p>
          <a routerLink="/" class="justify-self-start rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
            Buscar otro vuelo
          </a>
        </div>
      </article>
    } @else {
      <div class="mx-auto max-w-md rounded-xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
        <p class="font-semibold">Reserva {{ code() }}</p>
        <p class="mt-2 text-sm text-slate-500">
          El detalle del boleto solo se muestra justo después de la compra. Guarda tu código de reserva.
        </p>
        <a routerLink="/" class="mt-4 inline-block text-sm text-blue-700 hover:underline">← Volver a los vuelos</a>
      </div>
    }
  `,
})
export class TicketPage {
  /** Parámetro :code de la ruta. */
  readonly code = input.required<string>();

  private readonly lastTicket = inject(TicketStore).lastTicket;
  protected readonly ticket = computed(() => {
    const t = this.lastTicket();
    return t && t.reservation.reservationCode === this.code() ? t : null;
  });
  protected readonly fmt = { airportName, formatDate, formatPrice, formatTime };
}
