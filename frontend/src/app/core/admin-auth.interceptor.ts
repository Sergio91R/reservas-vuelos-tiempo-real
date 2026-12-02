import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { AdminAuthService } from './admin-auth.service';
import { ToastService } from './toast.service';

/**
 * Solo para /api/admin/*:
 *  - agrega `Authorization: Bearer <token>` si hay sesión;
 *  - si el servidor responde 401 (sesión vencida, servidor reiniciado), cierra
 *    la sesión local y lleva al login, volviendo luego a donde estaba.
 */
export const adminAuthInterceptor: HttpInterceptorFn = (req, next) => {
  const adminUrl = `${inject(API_BASE_URL)}/api/admin/`;
  if (!req.url.startsWith(adminUrl)) return next(req);

  const auth = inject(AdminAuthService);
  const router = inject(Router);
  const toasts = inject(ToastService);
  const isLogin = req.method === 'POST' && req.url === `${adminUrl}session`;
  const token = auth.token;
  const authorized = token && !isLogin ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authorized).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !isLogin) {
        auth.clear();
        toasts.show('warning', 'Tu sesión de administrador venció. Vuelve a iniciar sesión.');
        void router.navigate(['/admin/login'], { queryParams: { returnUrl: router.url } });
      }
      return throwError(() => err);
    }),
  );
};
