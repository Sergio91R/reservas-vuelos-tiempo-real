import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminAuthService } from './admin-auth.service';

/**
 * HU4: el dashboard solo lo abre un administrador. Sin sesión, lleva al login
 * y después vuelve a la página pedida. Es una ayuda de navegación: la
 * protección real está en el backend.
 */
export const adminGuard: CanActivateFn = (_route, state) => {
  if (inject(AdminAuthService).isAdmin()) return true;
  return inject(Router).createUrlTree(['/admin/login'], { queryParams: { returnUrl: state.url } });
};
