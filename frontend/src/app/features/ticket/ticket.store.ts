import { Injectable, signal } from '@angular/core';
import type { FlightSummaryDto, ReservationDto } from '@shared/contracts';

export interface Ticket {
  reservation: ReservationDto;
  flight: FlightSummaryDto;
}

/**
 * Último boleto emitido en esta sesión, para mostrarlo tras la compra.
 * (El backend no expone hoy un endpoint de consulta por código; si se
 * recarga la página del boleto, se informa al usuario.)
 */
@Injectable({ providedIn: 'root' })
export class TicketStore {
  readonly lastTicket = signal<Ticket | null>(null);
}
