import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { FlightSummaryDto, SearchFlightsQueryDto } from '@shared/contracts';
import { FlightsApiService } from '../../core/flights-api.service';
import { SocketService } from '../../core/socket.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage } from '../../core/api-error';
import { FlashTracker } from '../../core/flash-tracker';
import { flightStatusChangeMessage } from '../../core/flight-status-message';
import { AIRPORTS, airportName, formatDate, formatPrice, formatTime } from '../../core/format';
import { FlightStatusBadge } from '../../ui/flight-status-badge';

/**
 * HU1: búsqueda por origen, destino y fecha.
 * Regla de tiempo real: si un vuelo de la lista cambia de estado (retraso,
 * cancelación, agotado) o de ocupación, la tarjeta se actualiza y destella
 * sin recargar la página. Cuando un vuelo sale, desaparece de la lista.
 */
@Component({
  selector: 'app-flights-search-page',
  imports: [ReactiveFormsModule, RouterLink, FlightStatusBadge],
  templateUrl: './flights-search.page.html',
})
export class FlightsSearchPage implements OnInit {
  private readonly api = inject(FlightsApiService);
  private readonly socket = inject(SocketService);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly airports = Object.entries(AIRPORTS);
  protected readonly form = new FormGroup({
    origin: new FormControl('', { nonNullable: true }),
    destination: new FormControl('', { nonNullable: true }),
    date: new FormControl('', { nonNullable: true }),
  });

  protected readonly flights = signal<FlightSummaryDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly flash = new FlashTracker();
  private lastQuery: SearchFlightsQueryDto = {};

  protected readonly fmt = { airportName, formatDate, formatPrice, formatTime };

  ngOnInit(): void {
    this.search({});
    this.listenToRealtimeUpdates();
    this.destroyRef.onDestroy(() => this.flash.dispose());
  }

  protected onSubmit(): void {
    const { origin, destination, date } = this.form.getRawValue();
    this.search({ origin: origin || undefined, destination: destination || undefined, date: date || undefined });
  }

  protected clearFilters(): void {
    this.form.reset();
    this.search({});
  }

  private search(query: SearchFlightsQueryDto): void {
    this.lastQuery = query;
    this.loading.set(true);
    this.error.set(null);
    this.api.search(query).subscribe({
      next: (flights) => {
        this.flights.set(flights);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err));
        this.loading.set(false);
      },
    });
  }

  private listenToRealtimeUpdates(): void {
    this.socket
      .on('flight.statusChanged')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        const previous = this.flights().find((f) => f.id === updated.id);
        if (!previous) return;
        this.flights.update((list) => list.map((f) => (f.id === updated.id ? updated : f)));
        this.flash.flash(updated.id);
        const message = flightStatusChangeMessage(previous, updated);
        if (message) this.toasts.show(message.kind, message.text);
      });

    // El vuelo salió: ya no se puede reservar, así que se quita de los resultados.
    this.socket
      .on('flight.departed')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ flightId }) => {
        const flight = this.flights().find((f) => f.id === flightId);
        if (!flight) return;
        this.flights.update((list) => list.filter((f) => f.id !== flightId));
        this.toasts.show('info', `El vuelo ${flight.flightNumber} ya salió y no admite reservas.`);
      });

    this.socket
      .on('flight.occupancyUpdated')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ flightId, occupancy }) => {
        this.flights.update((list) => list.map((f) => (f.id === flightId ? { ...f, occupancy } : f)));
      });

    // Mientras el socket estuvo caído pudimos perder eventos: se vuelve a pedir la lista.
    this.socket.reconnected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.search(this.lastQuery));
  }

  protected canBook(flight: FlightSummaryDto): boolean {
    return flight.status !== 'CANCELLED' && !flight.departed && !flight.soldOut;
  }
}
