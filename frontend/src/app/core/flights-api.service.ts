import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import type {
  ConfirmReservationRequestDto,
  FlightDetailDto,
  FlightStatusDto,
  FlightSummaryDto,
  ReservationDto,
  SearchFlightsQueryDto,
  SeatLockResponseDto,
} from '@shared/contracts';
import { API_BASE_URL } from './api-config';
import { ServerClockService } from './server-clock.service';

/**
 * Cliente REST del backend. Todas las ÓRDENES van por aquí; el socket solo
 * escucha. Cada respuesta que trae `serverNow` sincroniza el reloj.
 */
@Injectable({ providedIn: 'root' })
export class FlightsApiService {
  private readonly http = inject(HttpClient);
  private readonly clock = inject(ServerClockService);
  private readonly api = `${inject(API_BASE_URL)}/api`;

  search(query: SearchFlightsQueryDto): Observable<FlightSummaryDto[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<FlightSummaryDto[]>(`${this.api}/flights`, { params });
  }

  getFlight(flightId: string): Observable<FlightDetailDto> {
    return this.http
      .get<FlightDetailDto>(`${this.api}/flights/${encodeURIComponent(flightId)}`)
      .pipe(tap((flight) => this.clock.sync(flight.serverNow)));
  }

  lockSeat(flightId: string, seatId: string): Observable<SeatLockResponseDto> {
    return this.http
      .post<SeatLockResponseDto>(this.seatLockUrl(flightId, seatId), null)
      .pipe(tap((res) => this.clock.sync(res.serverNow)));
  }

  releaseSeat(flightId: string, seatId: string): Observable<SeatLockResponseDto> {
    return this.http
      .delete<SeatLockResponseDto>(this.seatLockUrl(flightId, seatId))
      .pipe(tap((res) => this.clock.sync(res.serverNow)));
  }

  confirmReservation(flightId: string, body: ConfirmReservationRequestDto): Observable<ReservationDto> {
    return this.http.post<ReservationDto>(`${this.api}/flights/${encodeURIComponent(flightId)}/reservations`, body);
  }

  /** Simulación de la aerolínea (retraso/cancelación), usada desde el dashboard. */
  updateStatus(flightId: string, status: FlightStatusDto): Observable<FlightSummaryDto> {
    return this.http.patch<FlightSummaryDto>(`${this.api}/flights/${encodeURIComponent(flightId)}/status`, { status });
  }

  private seatLockUrl(flightId: string, seatId: string): string {
    return `${this.api}/flights/${encodeURIComponent(flightId)}/seats/${encodeURIComponent(seatId)}/lock`;
  }
}
