import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AdminAuthService } from './core/admin-auth.service';
import { ConnectionIndicator } from './ui/connection-indicator';
import { ToastContainer } from './ui/toast-container';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ConnectionIndicator, ToastContainer],
  template: `
    <header class="bg-slate-900 text-white">
      <div class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <a routerLink="/" class="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span aria-hidden="true">✈</span> Reservas en vivo
        </a>
        <nav class="flex gap-1 text-sm">
          <a routerLink="/" [routerLinkActiveOptions]="{ exact: true }" routerLinkActive="bg-white/15"
             class="rounded-md px-3 py-1.5 hover:bg-white/10">Vuelos</a>
          @if (auth.isAdmin()) {
            <a routerLink="/dashboard" routerLinkActive="bg-white/15"
               class="rounded-md px-3 py-1.5 hover:bg-white/10">Dashboard</a>
          }
        </nav>
        <div class="ml-auto flex items-center gap-3 text-sm">
          <app-connection-indicator />
          @if (auth.isAdmin()) {
            <span class="hidden text-white/70 sm:inline">Admin: {{ auth.username() }}</span>
            <button type="button" (click)="logout()" class="rounded-md px-3 py-1.5 hover:bg-white/10">Salir</button>
          } @else {
            <a routerLink="/admin/login" routerLinkActive="bg-white/15"
               class="rounded-md px-3 py-1.5 text-white/80 hover:bg-white/10">Administrador</a>
          }
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6">
      <router-outlet />
    </main>

    <app-toast-container />
  `,
})
export class App {
  protected readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);

  protected logout(): void {
    this.auth.logout();
    if (this.router.url.startsWith('/dashboard')) void this.router.navigateByUrl('/');
  }
}
