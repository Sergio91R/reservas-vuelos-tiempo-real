import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SeatMapStore } from './seat-map.store';
import { SeatMap } from './seat-map';
import { CheckoutData, CheckoutForm } from './checkout-form';
import { TicketStore } from '../ticket/ticket.store';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage } from '../../core/api-error';
import { airportName, formatCountdown, formatDate, formatPrice, formatTime } from '../../core/format';
import { FlightStatusBadge } from '../../ui/flight-status-badge';

/** HU2 (selección y bloqueo temporal) + HU3 (confirmación). */
@Component({
  selector: 'app-flight-detail-page',
  imports: [RouterLink, SeatMap, CheckoutForm, FlightStatusBadge],
  providers: [SeatMapStore],
  templateUrl: './flight-detail.page.html',
})
export class FlightDetailPage implements OnInit {
  /** Parámetro :flightId de la ruta (withComponentInputBinding). */
  readonly flightId = input.required<string>();

  protected readonly store = inject(SeatMapStore);
  private readonly tickets = inject(TicketStore);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly showCheckout = signal(false);
  protected readonly submitting = signal(false);
  protected readonly fmt = { airportName, formatCountdown, formatDate, formatPrice, formatTime };

  protected readonly total = computed(() => (this.store.flight()?.price ?? 0) * this.store.mySeats().length);

  ngOnInit(): void {
    this.store.init(this.flightId());
  }

  protected countdownClasses(remainingMs: number): string {
    if (remainingMs <= 20_000) return 'text-red-600';
    if (remainingMs <= 60_000) return 'text-amber-600';
    return 'text-blue-700';
  }

  protected onCheckout(data: CheckoutData): void {
    const flight = this.store.flight();
    if (!flight) return;
    this.submitting.set(true);
    this.store.confirm(data.passenger, data.payment).subscribe({
      next: (reservation) => {
        this.tickets.lastTicket.set({ reservation, flight });
        this.toasts.show('success', `¡Reserva confirmada! Código ${reservation.reservationCode}`);
        void this.router.navigate(['/reserva', reservation.reservationCode]);
      },
      error: (err) => {
        this.submitting.set(false);
        this.toasts.show('error', apiErrorMessage(err));
        this.store.reload();
      },
    });
  }
}
