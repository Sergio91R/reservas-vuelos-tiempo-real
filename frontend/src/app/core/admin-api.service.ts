import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { FlightSummaryDto, UpdateFlightStatusRequestDto } from '@shared/contracts';
import { API_BASE_URL } from './api-config';

/** Endpoints del administrador (HU4). El token lo agrega adminAuthInterceptor. */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly api = `${inject(API_BASE_URL)}/api/admin`;

  /** Todos los vuelos con su ocupación: datos del dashboard. */
  flights(): Observable<FlightSummaryDto[]> {
    return this.http.get<FlightSummaryDto[]>(`${this.api}/flights`);
  }

  /** La aerolínea retrasa (con minutos), cancela o reprograma a tiempo (regla de tiempo real de la HU1). */
  updateStatus(flightId: string, change: UpdateFlightStatusRequestDto): Observable<FlightSummaryDto> {
    return this.http.patch<FlightSummaryDto>(`${this.api}/flights/${encodeURIComponent(flightId)}/status`, change);
  }
}
