import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';
import { apiErrorMessage } from '../../core/api-error';

/** HU4: acceso del administrador al dashboard de ocupación. */
@Component({
  selector: 'app-admin-login-page',
  imports: [ReactiveFormsModule],
  template: `
    <section class="mx-auto mt-8 max-w-sm rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
      <h1 class="text-xl font-bold">Acceso de administrador</h1>
      <p class="mt-1 text-sm text-slate-500">El dashboard de ocupación solo está disponible para administradores.</p>

      <form [formGroup]="form" (ngSubmit)="submit()" class="mt-5 flex flex-col gap-4" novalidate>
        <label class="flex flex-col gap-1 text-sm font-medium">
          Usuario
          <input formControlName="username" autocomplete="username"
                 class="rounded-lg border border-slate-300 px-3 py-2 font-normal focus:border-blue-500 focus:outline-none" />
        </label>
        <label class="flex flex-col gap-1 text-sm font-medium">
          Contraseña
          <input formControlName="password" type="password" autocomplete="current-password"
                 class="rounded-lg border border-slate-300 px-3 py-2 font-normal focus:border-blue-500 focus:outline-none" />
        </label>

        @if (error(); as message) {
          <p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{{ message }}</p>
        }

        <button type="submit" [disabled]="form.invalid || submitting()"
                class="rounded-lg bg-slate-900 px-4 py-2.5 font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
          {{ submitting() ? 'Ingresando…' : 'Ingresar' }}
        </button>
      </form>
    </section>
  `,
})
export class AdminLoginPage implements OnInit {
  /** ?returnUrl= : a dónde volver después de iniciar sesión. */
  readonly returnUrl = input<string>();

  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  ngOnInit(): void {
    if (this.auth.isAdmin()) this.goBack();
  }

  protected submit(): void {
    if (this.form.invalid) return;
    this.submitting.set(true);
    this.error.set(null);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => this.goBack(),
      error: (err) => {
        this.submitting.set(false);
        this.error.set(apiErrorMessage(err));
        this.form.controls.password.reset();
      },
    });
  }

  /** Solo rutas internas: evita que ?returnUrl= redirija a otro sitio. */
  private goBack(): void {
    const target = this.returnUrl();
    void this.router.navigateByUrl(target?.startsWith('/') && !target.startsWith('//') ? target : '/dashboard');
  }
}
