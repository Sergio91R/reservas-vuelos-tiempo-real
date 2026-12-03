import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FlightSummaryDto, OccupancyDto, UpdateFlightStatusRequestDto } from '@shared/contracts';
import { AdminApiService } from '../../core/admin-api.service';
import { SocketService } from '../../core/socket.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage } from '../../core/api-error';
import { FlashTracker } from '../../core/flash-tracker';
import { formatDate, formatTime } from '../../core/format';
import { FlightStatusBadge } from '../../ui/flight-status-badge';
import { FlightStatusDialog } from './flight-status-dialog';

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
 * HU4: métricas de ocupación en tiempo real, solo para administradores
 * (ruta protegida con adminGuard; los datos vienen de /api/admin/flights). Reacciona al instante a cada
 * bloqueo, liberación (manual o por vencimiento) y reserva confirmada,
 * porque el servidor emite `flight.occupancyUpdated` a todos en cada caso.
 */
@Component({
  selector: 'app-dashboard-page',
  imports: [FlightStatusBadge, FlightStatusDialog],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly socket = inject(SocketService);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly segments = SEGMENTS;
  protected readonly flights = signal<FlightSummaryDto[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly lastUpdate = signal<Date | null>(null);
  protected readonly flash = new FlashTracker(1200);
  protected readonly fmt = { formatDate, formatTime };
  /** Vuelo cuyo estado se está cambiando (diálogo abierto) y si la petición está en curso. */
  protected readonly editing = signal<FlightSummaryDto | null>(null);
  protected readonly saving = signal(false);

  /** Totales de los vuelos activos: un vuelo cancelado no va a volar, así que su ocupación no cuenta. */
  protected readonly totals = computed(() =>
    this.flights()
      .filter((f) => f.status !== 'CANCELLED')
      .reduce(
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

    // Un vuelo que ya salió deja de aparecer: no hay nada que operar sobre él.
    this.socket
      .on('flight.departed')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ flightId }) => {
        const flight = this.flights().find((f) => f.id === flightId);
        if (!flight) return;
        this.flights.update((list) => list.filter((f) => f.id !== flightId));
        if (this.editing()?.id === flightId) this.editing.set(null);
        this.toasts.show('info', `El vuelo ${flight.flightNumber} salió y se retiró del tablero.`);
        this.lastUpdate.set(new Date());
      });

    this.socket.reconnected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected percent(flight: FlightSummaryDto, key: Segment['key']): number {
    return flight.occupancy.total === 0 ? 0 : (flight.occupancy[key] / flight.occupancy.total) * 100;
  }

  /** Simulación de la aerolínea: dispara la regla de tiempo real de la HU1. */
  protected applyStatus(flight: FlightSummaryDto, change: UpdateFlightStatusRequestDto): void {
    this.saving.set(true);
    this.api.updateStatus(flight.id, change).subscribe({
      next: () => {
        // La fila se actualiza con el evento flight.statusChanged, igual que en las demás pestañas.
        this.saving.set(false);
        this.editing.set(null);
        this.toasts.show('success', `Estado de ${flight.flightNumber} actualizado.`);
      },
      error: (err) => {
        this.saving.set(false);
        this.toasts.show('error', apiErrorMessage(err));
      },
    });
  }

  private load(): void {
    this.api.flights().subscribe({
      next: (flights) => {
        this.flights.set(flights);
        this.error.set(null);
        this.lastUpdate.set(new Date());
      },
      error: (err) => this.error.set(apiErrorMessage(err)),
    });
  }
}
