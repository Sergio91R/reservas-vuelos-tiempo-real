import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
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
          <a routerLink="/dashboard" routerLinkActive="bg-white/15"
             class="rounded-md px-3 py-1.5 hover:bg-white/10">Dashboard</a>
        </nav>
        <div class="ml-auto"><app-connection-indicator /></div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6">
      <router-outlet />
    </main>

    <app-toast-container />
  `,
})
export class App {}
