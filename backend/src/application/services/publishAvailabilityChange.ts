import { Flight } from '../../domain/Flight';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';

/**
 * Avisos comunes tras cualquier cambio en los asientos de un vuelo
 * (bloqueo, liberación, compra o vencimiento):
 *  - siempre la nueva ocupación (dashboard, HU4);
 *  - y `flight.statusChanged` SOLO si el vuelo se agotó o volvió a tener
 *    cupo (lista de búsqueda, HU1).
 *
 * `soldOutBefore` es `flight.isSoldOut` leído ANTES de mutar: así se emite
 * exactamente cuando cambia, en ambos sentidos, y no en cada operación.
 */
export function publishAvailabilityChange(
  publisher: RealtimeEventPublisher,
  flight: Flight,
  soldOutBefore: boolean,
): void {
  publisher.publishOccupancyUpdated(flight.id, flight.getOccupancyMetrics());
  if (flight.isSoldOut !== soldOutBefore) {
    publisher.publishFlightStatusChanged(flight.toSnapshot());
  }
}
