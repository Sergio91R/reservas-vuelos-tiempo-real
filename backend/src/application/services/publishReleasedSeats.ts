import { Flight } from '../../domain/Flight';
import { SeatSnapshot } from '../../domain/Seat';
import { RealtimeEventPublisher } from '../ports/RealtimeEventPublisher';

/**
 * Avisos tras liberar de golpe los asientos que se estaban comprando
 * (cancelación o salida del vuelo): un `seat.released` por asiento y la
 * nueva ocupación. Si no se liberó ninguno, no emite nada.
 *
 * Quien llama emite ANTES el evento del vuelo (`statusChanged` o `departed`),
 * para que los clientes ya sepan por qué se liberan y no los anuncien como
 * "vuelve a estar disponible".
 */
export function publishReleasedSeats(publisher: RealtimeEventPublisher, flight: Flight, releasedSeats: SeatSnapshot[]): void {
  if (releasedSeats.length === 0) return;
  for (const seat of releasedSeats) publisher.publishSeatReleased(flight.id, seat);
  publisher.publishOccupancyUpdated(flight.id, flight.getOccupancyMetrics());
}
