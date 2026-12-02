import { Routes } from '@angular/router';

/** Cada pantalla se carga bajo demanda (lazy loading). */
export const routes: Routes = [
  {
    path: '',
    title: 'Vuelos · Reservas en vivo',
    loadComponent: () => import('./features/flights/flights-search.page').then((m) => m.FlightsSearchPage),
  },
  {
    path: 'vuelos/:flightId',
    title: 'Elige tu asiento · Reservas en vivo',
    loadComponent: () => import('./features/seat-map/flight-detail.page').then((m) => m.FlightDetailPage),
  },
  {
    path: 'reserva/:code',
    title: 'Tu boleto · Reservas en vivo',
    loadComponent: () => import('./features/ticket/ticket.page').then((m) => m.TicketPage),
  },
  {
    path: 'dashboard',
    title: 'Dashboard · Reservas en vivo',
    loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  { path: '**', redirectTo: '' },
];
