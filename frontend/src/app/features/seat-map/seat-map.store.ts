import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MonoTypeOperatorFunction, Observable, filter, tap } from 'rxjs';
import type { FlightDetailDto, PassengerDto, ReservationDto, SeatDto } from '@shared/contracts';
import { FlightsApiService } from '../../core/flights-api.service';
import { SocketService } from '../../core/socket.service';
import { ServerClockService } from '../../core/server-clock.service';
import { ToastService } from '../../core/toast.service';
import { FlashTracker } from '../../core/flash-tracker';
import { apiErrorCode, apiErrorMessage } from '../../core/api-error';
import { MAX_SEATS_PER_RESERVATION } from '../../core/api-config';
import { formatDuration } from '../../core/format';
import { flightStatusChangeMessage } from '../../core/flight-status-message';

/** Cómo se pinta un asiento para ESTE cliente. */
export type SeatView = 'available' | 'mine' | 'taken' | 'reserved';

export interface SeatRow {
  row: number;
  cabin: 'BUSINESS' | 'ECONOMY';
  left: SeatDto[];
  right: SeatDto[];
}

/** Un asiento bloqueado (mío o de otro usuario) con el tiempo que le queda. */
export interface LockedSeat {
  seat: SeatDto;
  remainingMs: number;
}

const LEFT_COLUMNS = new Set(['A', 'B', 'C']);

/**
 * Estado y lógica del mapa de asientos de UN vuelo (se provee por pantalla).
 *
 * Fuentes de verdad, en orden:
 *  1. REST al entrar (y al reconectar): foto completa del vuelo.
 *  2. Eventos de socket: cambios incrementales de otros clientes.
 *  3. Respuestas de MIS acciones (bloquear/liberar).
 * El reloj usado para vencer bloqueos es el del servidor (ServerClockService).
 */
@Injectable()
export class SeatMapStore {
  private readonly api = inject(FlightsApiService);
  private readonly socket = inject(SocketService);
  private readonly clock = inject(ServerClockService);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly flight = signal<FlightDetailDto | null>(null);
  readonly loadError = signal<string | null>(null);
  /** Asientos bloqueados por este cliente. */
  readonly mine = signal<ReadonlySet<string>>(new Set());
  /** Asientos con una petición mía en curso (bloquear o liberar). */
  readonly pending = signal<ReadonlySet<string>>(new Set());
  readonly flash = new FlashTracker(900);

  private flightId = '';

  readonly isCancelled = computed(() => this.flight()?.status === 'CANCELLED');
  readonly isDeparted = computed(() => this.flight()?.departed === true);
  /**
   * Vuelo cerrado: cancelado o ya salió. No se puede seleccionar ni comprar,
   * y el servidor ya liberó todos los bloqueos (los avisos de "vuelve a estar
   * disponible" no aplican).
   */
  readonly isClosed = computed(() => this.isCancelled() || this.isDeparted());

  readonly rows = computed<SeatRow[]>(() => {
    const byRow = new Map<number, SeatRow>();
    for (const seat of this.flight()?.seats ?? []) {
      const row = byRow.get(seat.row) ?? { row: seat.row, cabin: seat.cabinClass, left: [], right: [] };
      (LEFT_COLUMNS.has(seat.column) ? row.left : row.right).push(seat);
      byRow.set(seat.row, row);
    }
    return [...byRow.values()].sort((a, b) => a.row - b.row);
  });

  /** Mis asientos con su cuenta regresiva (se recalcula cada segundo con el reloj del servidor). */
  readonly mySeats = computed<LockedSeat[]>(() => {
    const now = this.clock.now();
    const mine = this.mine();
    return (this.flight()?.seats ?? [])
      .filter((seat) => mine.has(seat.id) && seat.lockExpiresAt)
      .map((seat) => ({ seat, remainingMs: Date.parse(seat.lockExpiresAt!) - now }));
  });

  /**
   * HU2: asientos bloqueados por OTROS usuarios y cuánto falta para que se
   * liberen. Incluye los que ya estaban bloqueados al entrar al mapa (quien
   * llega tarde no vio el aviso del bloqueo). Los que vencen primero, arriba.
   */
  readonly lockedByOthers = computed<LockedSeat[]>(() => {
    const now = this.clock.now();
    const mine = this.mine();
    return (this.flight()?.seats ?? [])
      .filter((seat) => seat.status === 'LOCKED' && !mine.has(seat.id) && seat.lockExpiresAt)
      .map((seat) => ({ seat, remainingMs: Date.parse(seat.lockExpiresAt!) - now }))
      .filter((item) => item.remainingMs > 0)
      .sort((a, b) => a.remainingMs - b.remainingMs);
  });

  /** Tiempo que le queda al bloqueo de un asiento (null si no está bloqueado). */
  remainingMs(seat: SeatDto): number | null {
    if (seat.status !== 'LOCKED' || !seat.lockExpiresAt) return null;
    return Math.max(0, Date.parse(seat.lockExpiresAt) - this.clock.now());
  }

  constructor() {
    // Cada tic del reloj: libera EN LA VISTA los bloqueos que ya vencieron.
    effect(() => {
      const now = this.clock.now();
      untracked(() => this.expireLocks(now));
    });
    this.destroyRef.onDestroy(() => {
      this.flash.dispose();
      if (this.flightId) this.socket.leaveFlight(this.flightId);
      this.releaseAllMine();
    });
  }

  init(flightId: string): void {
    this.flightId = flightId;
    this.socket.joinFlight(flightId);
    this.reload();
    this.listenToRealtimeUpdates();
  }

  reload(): void {
    this.api.getFlight(this.flightId).subscribe({
      next: (detail) => {
        this.flight.set(detail);
        this.mine.set(new Set(detail.myLockedSeatIds));
        this.loadError.set(null);
      },
      error: (err) => this.loadError.set(apiErrorMessage(err)),
    });
  }

  viewOf(seat: SeatDto): SeatView {
    if (seat.status === 'RESERVED') return 'reserved';
    if (seat.status === 'LOCKED') return this.mine().has(seat.id) ? 'mine' : 'taken';
    return 'available';
  }

  /** Clic en un asiento: bloquear si está libre, liberar si es mío. */
  toggle(seat: SeatDto): void {
    if (this.pending().has(seat.id) || this.isClosed()) return;
    const view = this.viewOf(seat);
    if (view === 'available') this.lock(seat);
    else if (view === 'mine') this.release(seat);
  }

  /** Confirma la compra de todos mis asientos (HU3). */
  confirm(passenger: PassengerDto, payment: { cardHolder: string; cardNumber: string }): Observable<ReservationDto> {
    const seatIds = [...this.mine()];
    return this.api.confirmReservation(this.flightId, { seatIds, passenger, payment }).pipe(
      // Ya no son "míos bloqueados": son una reserva. Así no se liberan al salir de la pantalla.
      tap(() => this.mine.set(new Set())),
    );
  }

  // ---------------------------------------------------------------------------

  private lock(seat: SeatDto): void {
    if (this.mine().size >= MAX_SEATS_PER_RESERVATION) {
      this.toasts.show('warning', `Puedes elegir como máximo ${MAX_SEATS_PER_RESERVATION} asientos por compra.`);
      return;
    }
    this.setPending(seat.id, true);
    this.api.lockSeat(this.flightId, seat.id).subscribe({
      next: ({ seat: updated }) => {
        this.applySeat(updated);
        this.updateMine(seat.id, true);
        this.setPending(seat.id, false);
      },
      error: (err) => {
        this.setPending(seat.id, false);
        this.updateMine(seat.id, false);
        const message =
          apiErrorCode(err) === 'SEAT_NOT_AVAILABLE'
            ? `Otro usuario acaba de tomar el asiento ${seat.seatNumber}.`
            : apiErrorMessage(err);
        this.toasts.show('warning', message);
      },
    });
  }

  private release(seat: SeatDto): void {
    this.setPending(seat.id, true);
    this.api.releaseSeat(this.flightId, seat.id).subscribe({
      next: ({ seat: updated }) => {
        this.applySeat(updated);
        this.updateMine(seat.id, false);
        this.setPending(seat.id, false);
      },
      error: (err) => {
        this.setPending(seat.id, false);
        this.toasts.show('error', apiErrorMessage(err));
        this.reload();
      },
    });
  }

  /** Los eventos seat.* llegan solo del room de este vuelo, pero los de ocupación son globales. */
  private forThisFlight<T extends { flightId: string }>(): MonoTypeOperatorFunction<T> {
    return filter((event: T) => event.flightId === this.flightId);
  }

  private listenToRealtimeUpdates(): void {
    this.socket
      .on('seat.locked')
      .pipe(this.forThisFlight(), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ seat }) => {
        if (this.pending().has(seat.id)) {
          // Es el eco de MI propio bloqueo (puede llegar antes que la respuesta REST).
          this.applySeat(seat);
          this.updateMine(seat.id, true);
          return;
        }
        if (this.mine().has(seat.id)) {
          // Mi bloqueo venció y otro cliente tomó el asiento.
          this.updateMine(seat.id, false);
          this.toasts.show('warning', `Tu bloqueo del asiento ${seat.seatNumber} venció y otro usuario lo tomó.`);
        } else if (seat.lockExpiresAt) {
          // HU2: avisar a los demás que el asiento quedó bloqueado y por cuánto tiempo.
          const duration = formatDuration(Date.parse(seat.lockExpiresAt) - this.clock.serverNow());
          this.toasts.show(
            'info',
            `Otro usuario está comprando el asiento ${seat.seatNumber}. Si no completa la compra en ${duration}, el asiento se libera.`,
          );
        }
        this.applySeat(seat);
        this.flash.flash(seat.id);
      });

    this.socket
      .on('seat.released')
      .pipe(this.forThisFlight(), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ seat }) => {
        const wasMine = this.mine().has(seat.id);
        const fromOthers = !this.pending().has(seat.id);
        if (this.isClosed()) {
          // Liberación por cancelación o salida del vuelo: ya se avisó con un solo mensaje.
          this.updateMine(seat.id, false);
        } else if (wasMine && fromOthers) {
          this.updateMine(seat.id, false);
          this.toasts.show('warning', `Tu bloqueo del asiento ${seat.seatNumber} expiró y fue liberado.`);
        } else if (!wasMine && fromOthers) {
          // HU2: otro usuario soltó el asiento. Si la vista ya lo había liberado
          // al vencer (expireLocks), ese aviso ya salió: no se repite.
          const previous = this.flight()?.seats.find((s) => s.id === seat.id);
          if (previous?.status === 'LOCKED') this.notifyReleasedByOther(previous);
        }
        this.applySeat(seat);
        if (fromOthers) this.flash.flash(seat.id);
      });

    this.socket
      .on('seat.reserved')
      .pipe(this.forThisFlight(), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ seat }) => {
        this.updateMine(seat.id, false);
        this.applySeat(seat);
        this.flash.flash(seat.id);
      });

    this.socket
      .on('flight.occupancyUpdated')
      .pipe(this.forThisFlight(), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ occupancy }) => this.flight.update((f) => (f ? { ...f, occupancy } : f)));

    this.socket
      .on('flight.statusChanged')
      .pipe(
        filter((summary) => summary.id === this.flightId),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary) => {
        const previous = this.flight();
        if (!previous) return;
        // El resumen trae estado, retraso, horas estimadas, motivo y ocupación; los asientos no cambian aquí.
        this.flight.set({ ...previous, ...summary });
        const message = flightStatusChangeMessage(previous, summary);
        if (!message) return;
        const lostSeats = summary.status === 'CANCELLED' && this.mine().size > 0;
        this.toasts.show(message.kind, lostSeats ? `${message.text} Los asientos que tenías seleccionados se liberaron.` : message.text);
      });

    // Llegó la hora de salida: se cierra el mapa. El servidor libera los bloqueos justo después.
    this.socket
      .on('flight.departed')
      .pipe(this.forThisFlight(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const flight = this.flight();
        if (!flight || flight.departed) return;
        this.flight.set({ ...flight, departed: true });
        this.toasts.show('warning', `El vuelo ${flight.flightNumber} ya salió: no es posible reservar.`);
      });

    // Al reconectar se pudieron perder eventos: se vuelve a pedir la foto completa.
    this.socket.reconnected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  /**
   * Un bloqueo cuya fecha de vencimiento (del servidor) ya pasó se muestra
   * libre de inmediato. El barrido del servidor confirmará con
   * `seat.released` en unos segundos; para entonces la vista ya coincide.
   */
  private expireLocks(now: number): void {
    const flight = this.flight();
    if (!flight || this.isClosed()) return;
    const expired = flight.seats.filter(
      (s) => s.status === 'LOCKED' && s.lockExpiresAt && Date.parse(s.lockExpiresAt) <= now && !this.pending().has(s.id),
    );
    for (const seat of expired) {
      if (this.mine().has(seat.id)) {
        this.updateMine(seat.id, false);
        this.toasts.show('warning', `Se acabó el tiempo: tu asiento ${seat.seatNumber} fue liberado.`);
      } else {
        this.notifyReleasedByOther(seat);
        this.flash.flash(seat.id);
      }
      this.applySeat({ ...seat, status: 'AVAILABLE', lockExpiresAt: null });
    }
  }

  /**
   * HU2: un asiento que otro usuario tenía bloqueado vuelve a estar libre.
   * El motivo se deduce del bloqueo que conocíamos: si ya había vencido, el
   * otro usuario no pagó a tiempo; si no, lo desmarcó él mismo.
   */
  private notifyReleasedByOther(previous: SeatDto): void {
    const expired = !!previous.lockExpiresAt && Date.parse(previous.lockExpiresAt) <= this.clock.serverNow();
    const reason = expired ? 'el otro usuario no completó la compra a tiempo' : 'el otro usuario lo dejó libre';
    this.toasts.show('info', `El asiento ${previous.seatNumber} vuelve a estar disponible: ${reason}.`);
  }

  private applySeat(updated: SeatDto): void {
    this.flight.update((f) => (f ? { ...f, seats: f.seats.map((s) => (s.id === updated.id ? updated : s)) } : f));
  }

  private updateMine(seatId: string, isMine: boolean): void {
    this.mine.update((set) => {
      if (set.has(seatId) === isMine) return set;
      const next = new Set(set);
      if (isMine) next.add(seatId);
      else next.delete(seatId);
      return next;
    });
  }

  private setPending(seatId: string, isPending: boolean): void {
    this.pending.update((set) => {
      const next = new Set(set);
      if (isPending) next.add(seatId);
      else next.delete(seatId);
      return next;
    });
  }

  /** Al salir de la pantalla se liberan los asientos que el usuario no compró. */
  private releaseAllMine(): void {
    if (this.isClosed()) return; // el servidor ya los liberó
    for (const seatId of this.mine()) {
      this.api.releaseSeat(this.flightId, seatId).subscribe({ error: () => undefined });
    }
  }
}
