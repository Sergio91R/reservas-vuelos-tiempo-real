import { ReleaseExpiredLocksUseCase } from '../../application/use-cases';

/**
 * Ejecuta ReleaseExpiredLocksUseCase cada `intervalMs`. Es el único
 * componente que libera locks vencidos (ver Seat), así que es el que
 * garantiza que los clientes reciban `seat.released` cuando nadie paga.
 */
export class LockSweeper {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly releaseExpiredLocks: ReleaseExpiredLocksUseCase,
    private readonly intervalMs: number,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      try {
        this.releaseExpiredLocks.execute();
      } catch (err) {
        // Un fallo en un barrido no debe matar el intervalo ni el proceso.
        console.error('[sweeper] Error liberando locks vencidos:', err);
      }
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
