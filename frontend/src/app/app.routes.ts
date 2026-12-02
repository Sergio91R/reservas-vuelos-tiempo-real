import { Routes } from '@angular/router';
import { adminGuard } from './core/admin.guard';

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
    path: 'admin/login',
    title: 'Acceso de administrador · Reservas en vivo',
    loadComponent: () => import('./features/admin/admin-login.page').then((m) => m.AdminLoginPage),
  },
  {
    // HU4: solo administradores (el backend también lo exige en /api/admin/*).
    path: 'dashboard',
    title: 'Dashboard · Reservas en vivo',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  { path: '**', redirectTo: '' },
];
