import { signal } from '@angular/core';

/**
 * Marca elementos (por id) como "recién cambiados" durante `durationMs`,
 * para aplicarles una animación CSS de destello. Si el mismo id cambia
 * otra vez mientras destella, se quita y se vuelve a poner en el siguiente
 * frame para que la animación se reinicie.
 */
export class FlashTracker {
  private readonly ids = signal<ReadonlySet<string>>(new Set());
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(private readonly durationMs = 1200) {}

  has(id: string): boolean {
    return this.ids().has(id);
  }

  flash(id: string): void {
    const wasFlashing = this.timers.has(id);
    clearTimeout(this.timers.get(id));
    if (wasFlashing) {
      this.remove(id);
      requestAnimationFrame(() => this.add(id));
    } else {
      this.add(id);
    }
    this.timers.set(
      id,
      setTimeout(() => {
        this.timers.delete(id);
        this.remove(id);
      }, this.durationMs),
    );
  }

  dispose(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }

  private add(id: string): void {
    this.ids.update((set) => new Set(set).add(id));
  }

  private remove(id: string): void {
    this.ids.update((set) => {
      const next = new Set(set);
      next.delete(id);
      return next;
    });
  }
}
