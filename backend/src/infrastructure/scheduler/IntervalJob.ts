/**
 * Ejecuta tareas periódicas cada `intervalMs`. Se usa para:
 *  - ReleaseExpiredLocksUseCase: el ÚNICO que libera bloqueos vencidos (ver
 *    Seat), así que garantiza que los clientes reciban `seat.released` cuando
 *    nadie paga;
 *  - CloseDepartedFlightsUseCase: retira los vuelos que ya salieron.
 *
 * Cada tarea va en su propio try/catch: si una falla, las demás siguen y el
 * intervalo no se detiene.
 */
export class IntervalJob {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly tasks: { name: string; run: () => void }[],
    private readonly intervalMs: number,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.runOnce(), this.intervalMs);
  }

  runOnce(): void {
    for (const task of this.tasks) {
      try {
        task.run();
      } catch (err) {
        console.error(`[scheduler] Error en "${task.name}":`, err);
      }
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
