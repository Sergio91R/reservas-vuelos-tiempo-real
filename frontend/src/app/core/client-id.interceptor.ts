import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_BASE_URL } from './api-config';
import { ClientIdService } from './client-id.service';

/** Agrega X-Client-Id a toda petición hacia nuestro backend (y solo a esas). */
export const clientIdInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(inject(API_BASE_URL))) return next(req);
  const clientId = inject(ClientIdService).clientId;
  return next(req.clone({ setHeaders: { 'X-Client-Id': clientId } }));
};
