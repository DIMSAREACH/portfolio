import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Functional HTTP Interceptor to attach JWT Bearer token and enforce credentials
 * Aligned with PRD Section 10.3
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.accessToken();

  let modifiedReq = req;

  // Always enable credentials for cookie passing (refresh tokens)
  if (!modifiedReq.withCredentials) {
    modifiedReq = modifiedReq.clone({
      withCredentials: true,
    });
  }

  // Only disable HTTP caching on authenticated/admin routes so public GET endpoints
  // can benefit from browser/CDN caching and avoid unnecessary CORS preflight requests.
  const isPrivateRoute = req.url.includes('/admin') || req.url.includes('/auth');
  const headersToAdd: Record<string, string> = {};

  if (isPrivateRoute) {
    headersToAdd['Cache-Control'] = 'no-cache';
    headersToAdd['Pragma'] = 'no-cache';
  }

  // Attach Authorization header if access token exists in memory and header isn't already present
  if (token && !modifiedReq.headers.has('Authorization')) {
    headersToAdd['Authorization'] = `Bearer ${token}`;
  }

  if (Object.keys(headersToAdd).length > 0) {
    modifiedReq = modifiedReq.clone({
      setHeaders: headersToAdd,
    });
  }

  return next(modifiedReq);
};
