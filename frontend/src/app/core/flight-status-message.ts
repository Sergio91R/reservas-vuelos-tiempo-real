import type { FlightSummaryDto } from '@shared/contracts';
import { formatDelay, formatTime } from './format';
import type { ToastKind } from './toast.service';

/**
 * Texto de la notificación cuando la aerolínea cambia el estado de un vuelo.
 * Lo usan la búsqueda y el mapa de asientos para que el pasajero lea lo mismo
 * en ambos lados. Devuelve null si el cambio no merece aviso.
 */
export function flightStatusChangeMessage(
  previous: FlightSummaryDto,
  updated: FlightSummaryDto,
): { kind: ToastKind; text: string } | null {
  const name = updated.flightNumber;

  if (updated.status === 'CANCELLED' && previous.status !== 'CANCELLED') {
    const reason = updated.cancellationReason ? `: ${updated.cancellationReason.replace(/[.\s]+$/, '')}.` : '.';
    return { kind: 'error', text: `El vuelo ${name} fue cancelado${reason}` };
  }
  if (updated.status === 'DELAYED' && updated.delayMinutes !== previous.delayMinutes) {
    return {
      kind: 'warning',
      text: `El vuelo ${name} tiene un retraso de ${formatDelay(updated.delayMinutes)}: nueva salida ${formatTime(updated.departureTime)}.`,
    };
  }
  if (updated.status === 'SCHEDULED' && previous.status === 'DELAYED') {
    return { kind: 'info', text: `El vuelo ${name} vuelve a estar a tiempo: sale a las ${formatTime(updated.departureTime)}.` };
  }
  if (!previous.soldOut && updated.soldOut) {
    return { kind: 'info', text: `El vuelo ${name} se agotó.` };
  }
  return null;
}
