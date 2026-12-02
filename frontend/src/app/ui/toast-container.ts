import { Component, inject } from '@angular/core';
import { ToastKind, ToastService } from '../core/toast.service';

const KIND_CLASSES: Record<ToastKind, string> = {
  info: 'border-blue-200 bg-blue-50 text-blue-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  error: 'border-red-200 bg-red-50 text-red-900',
};

@Component({
  selector: 'app-toast-container',
  template: `
    <div class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      @for (toast of toasts.toasts(); track toast.id) {
        <div class="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg {{ kindClasses[toast.kind] }}">
          <p class="flex-1">{{ toast.text }}</p>
          <button type="button" class="opacity-60 hover:opacity-100" (click)="toasts.dismiss(toast.id)" aria-label="Cerrar">✕</button>
        </div>
      }
    </div>
  `,
})
export class ToastContainer {
  protected readonly toasts = inject(ToastService);
  protected readonly kindClasses = KIND_CLASSES;
}
