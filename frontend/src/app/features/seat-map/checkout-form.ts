import { Component, input, output } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import type { PassengerDto } from '@shared/contracts';

export interface CheckoutData {
  passenger: PassengerDto;
  payment: { cardHolder: string; cardNumber: string };
}

/** 13 a 19 dígitos, admitiendo espacios o guiones de formato (igual que el backend). */
function cardNumberValidator(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value ?? '';
  if (!/^[\d -]*$/.test(value)) return { cardNumber: true };
  const digits = value.replace(/\D/g, '').length;
  return digits >= 13 && digits <= 19 ? null : { cardNumber: true };
}

/** Datos del pasajero y pago FICTICIO (HU3). Las reglas replican las del backend. */
@Component({
  selector: 'app-checkout-form',
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-3" novalidate>
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">Datos del pasajero y pago</h3>
        <button type="button" (click)="fillDemoData()" class="text-xs font-medium text-blue-700 hover:underline">
          Usar datos de prueba
        </button>
      </div>

      <label class="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Nombre completo
        <input formControlName="fullName" autocomplete="name" class="rounded-lg border border-slate-300 px-3 py-2 font-normal" />
        @if (showError('fullName')) { <span class="text-xs text-red-600">Escribe tu nombre (mínimo 3 letras).</span> }
      </label>

      <label class="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Correo electrónico
        <input formControlName="email" type="email" autocomplete="email" class="rounded-lg border border-slate-300 px-3 py-2 font-normal" />
        @if (showError('email')) { <span class="text-xs text-red-600">Escribe un correo válido.</span> }
      </label>

      <label class="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Titular de la tarjeta
        <input formControlName="cardHolder" autocomplete="cc-name" class="rounded-lg border border-slate-300 px-3 py-2 font-normal" />
        @if (showError('cardHolder')) { <span class="text-xs text-red-600">Escribe el nombre del titular.</span> }
      </label>

      <label class="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Número de tarjeta (ficticio)
        <input formControlName="cardNumber" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242"
               class="rounded-lg border border-slate-300 px-3 py-2 font-normal tracking-wider" />
        @if (showError('cardNumber')) { <span class="text-xs text-red-600">Debe tener entre 13 y 19 dígitos.</span> }
      </label>

      <p class="rounded-md bg-slate-50 p-2 text-xs text-slate-500">
        Pago simulado: no se procesa ningún cobro. Solo se guardan los últimos 4 dígitos.
      </p>

      <button type="submit" [disabled]="submitting()"
              class="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60">
        {{ submitting() ? 'Procesando…' : 'Confirmar y pagar' }}
      </button>
    </form>
  `,
})
export class CheckoutForm {
  readonly submitting = input(false);
  readonly submitted = output<CheckoutData>();

  protected readonly form = new FormGroup({
    fullName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3), Validators.maxLength(100)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    cardHolder: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3), Validators.maxLength(100)] }),
    cardNumber: new FormControl('', { nonNullable: true, validators: [Validators.required, cardNumberValidator] }),
  });

  protected showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected fillDemoData(): void {
    this.form.setValue({
      fullName: 'Ana Pérez',
      email: 'ana.perez@correo.com',
      cardHolder: 'ANA PEREZ',
      cardNumber: '4242 4242 4242 4242',
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { fullName, email, cardHolder, cardNumber } = this.form.getRawValue();
    this.submitted.emit({ passenger: { fullName, email }, payment: { cardHolder, cardNumber } });
  }
}
