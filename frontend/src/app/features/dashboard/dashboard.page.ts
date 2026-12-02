import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FlightStatusDto, FlightSummaryDto, OccupancyDto } from '@shared/contracts';
import { FlightsApiService } from '../../core/flights-api.service';
import { SocketService } from '../../core/socket.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage } from '../../core/api-error';
import { FlashTracker } from '../../core/flash-tracker';
import { formatDate, formatTime } from '../../core/format';
import { FlightStatusBadge } from '../../ui/flight-status-badge';

interface Segment {
  key: keyof Omit<OccupancyDto, 'total'>;
  label: string;
  color: string;
}

/**
 * Mismos colores que el mapa de asientos (validados para daltonismo con el
 * validador de paleta: verde 600 / ámbar 500 / gris 400). El gris de
 * "ocupado" es neutro a propósito; nunca se depende solo del color: cada
 * fila muestra también los números, y hay leyenda.
 */
const SEGMENTS: Segment[] = [
  { key: 'available', label: 'Disponibles', color: 'bg-emerald-600' },
  { key: 'locked', label: 'Bloqueados', color: 'bg-amber-500' },
  { key: 'reserved', label: 'Ocupados', color: 'bg-slate-400' },
];

/**
 * HU4: métricas de ocupación en tiempo real. Reacciona al instante a cada
 * bloqueo, liberación (manual o por vencimiento) y reserva confirmada,
 * porque el servidor emite `flight.occupancyUpdated` a todos en cada caso.
 */
@Component({
  selector: 'app-dashboard-page',
  imports: [FlightStatusBadge],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage implements OnInit {
  private readonly api = inject(FlightsApiService);
  private readonly socket = inject(SocketService);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly segments = SEGMENTS;
  protected readonly flights = signal<FlightSummaryDto[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly lastUpdate = signal<Date | null>(null);
  protected readonly flash = new FlashTracker(1200);
  protected readonly fmt = { formatDate, formatTime };

  protected readonly totals = computed(() =>
    this.flights().reduce(
      (acc, f) => ({
        total: acc.total + f.occupancy.total,
        available: acc.available + f.occupancy.available,
        locked: acc.locked + f.occupancy.locked,
        reserved: acc.reserved + f.occupancy.reserved,
      }),
      { total: 0, available: 0, locked: 0, reserved: 0 } as OccupancyDto,
    ),
  );

  ngOnInit(): void {
    this.load();
    this.destroyRef.onDestroy(() => this.flash.dispose());

    this.socket
      .on('flight.occupancyUpdated')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ flightId, occupancy }) => {
        this.flights.update((list) => list.map((f) => (f.id === flightId ? { ...f, occupancy } : f)));
        this.flash.flash(flightId);
        this.lastUpdate.set(new Date());
      });

    this.socket
      .on('flight.statusChanged')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        this.flights.update((list) => list.map((f) => (f.id === updated.id ? updated : f)));
        this.flash.flash(updated.id);
        this.lastUpdate.set(new Date());
      });

    this.socket.reconnected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected percent(flight: FlightSummaryDto, key: Segment['key']): number {
    return flight.occupancy.total === 0 ? 0 : (flight.occupancy[key] / flight.occupancy.total) * 100;
  }

  /** Simulación de la aerolínea: dispara la regla de tiempo real de la HU1. */
  protected setStatus(flight: FlightSummaryDto, status: FlightStatusDto): void {
    this.api.updateStatus(flight.id, status).subscribe({
      error: (err) => this.toasts.show('error', apiErrorMessage(err)),
    });
  }

  private load(): void {
    this.api.search({}).subscribe({
      next: (flights) => {
        this.flights.set(flights);
        this.error.set(null);
        this.lastUpdate.set(new Date());
      },
      error: (err) => this.error.set(apiErrorMessage(err)),
    });
  }
}
