import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Route, Router, UrlTree } from '@angular/router';
import { Observable, map } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { rutaInicio } from './roles';

function rolesDe(route: Route | { data?: Route['data'] }): string[] | undefined {
  return route.data?.['roles'] as string[] | undefined;
}

/*
 * Los guards deciden con la sesión que confirma el servidor (GET /usuarios/me), nunca con datos
 * guardados en el navegador: cambiar algo en localStorage no habilita ninguna pantalla.
 * La primera vez (o después de recargar) esperan la respuesta; después la sesión queda en memoria.
 * De todos modos, la autorización real la hace el back en cada pedido (protectRoute + requireRole).
 */

/**
 * canMatch: la ruta solo "existe" para los roles indicados en data.roles.
 * Si no coincide, el router prueba la siguiente ruta; así /ventas puede ser
 * el listado del personal o "Mis compras" del cliente según quién esté logueado.
 * Sin sesión, manda al login.
 */
export const rolesMatchGuard: CanMatchFn = (route): Observable<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const roles = rolesDe(route);

  return auth.cargarSesion().pipe(
    map((sesion) => {
      if (!sesion) return router.createUrlTree(['/login']);
      return !roles || roles.includes(sesion.rol);
    }),
  );
};

/** canActivate equivalente, para rutas hijas dentro de un módulo. */
export const rolesActivateGuard: CanActivateFn = (route): Observable<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const roles = rolesDe(route);

  return auth.cargarSesion().pipe(
    map((sesion) => {
      if (!sesion) return router.createUrlTree(['/login']);
      if (!roles || roles.includes(sesion.rol)) return true;
      return router.createUrlTree([rutaInicio(sesion.rol)]);
    }),
  );
};

/** El login solo se muestra sin sesión; con sesión, va a la pantalla de inicio del rol. */
export const invitadoGuard: CanMatchFn = (): Observable<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.cargarSesion().pipe(
    map((sesion) => {
      if (!sesion) return true;
      // Un rol desconocido (no debería pasar: viene del servidor) se descarta
      if (!ROLES_VALIDOS.includes(sesion.rol)) {
        auth.logout();
        return true;
      }
      return router.createUrlTree([rutaInicio(sesion.rol)]);
    }),
  );
};

const ROLES_VALIDOS = ['admin', 'vendedor', 'operario', 'cliente'];
