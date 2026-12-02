import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import type { AdminLoginRequestDto, AdminSessionDto } from '@shared/contracts';
import { API_BASE_URL } from './api-config';

const STORAGE_KEY = 'admin-session';

/**
 * Sesión del administrador (HU4). El token se guarda en sessionStorage, igual
 * que el id de cliente: se mantiene al recargar y se pierde al cerrar la
 * pestaña. Esta señal solo decide qué muestra la interfaz; quien de verdad
 * protege el dashboard es el backend, que valida el token en cada petición.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/api/admin/session`;

  private readonly session = signal<AdminSessionDto | null>(this.restore());

  readonly username = computed(() => this.session()?.username ?? null);
  readonly isAdmin = computed(() => {
    const session = this.session();
    return !!session && Date.parse(session.expiresAt) > Date.now();
  });

  get token(): string | null {
    return this.isAdmin() ? this.session()!.token : null;
  }

  login(credentials: AdminLoginRequestDto): Observable<AdminSessionDto> {
    return this.http.post<AdminSessionDto>(this.url, credentials).pipe(tap((session) => this.store(session)));
  }

  /** Cierra la sesión en el servidor (invalida el token) y en el navegador. */
  logout(): void {
    // Si el servidor no responde, el token igual vence solo (TTL); salir del navegador no debe bloquearse por eso.
    if (this.token) this.http.delete(this.url).subscribe({ error: () => undefined });
    this.clear();
  }

  /** La sesión ya no es válida en el servidor (venció o se reinició): solo se limpia aquí. */
  clear(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this.session.set(null);
  }

  private store(session: AdminSessionDto): void {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    this.session.set(session);
  }

  private restore(): AdminSessionDto | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AdminSessionDto) : null;
    } catch {
      return null;
    }
  }
}
