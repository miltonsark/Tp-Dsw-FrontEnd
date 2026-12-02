import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { AuthService, Sesion } from '../services/auth.service';
import { invitadoGuard, rolesActivateGuard, rolesMatchGuard } from './role.guard';

const sesion = (rol: string): Sesion => ({
  usuarioId: 'u1', usuario: 'x', rol, clienteId: null, vendedorId: null, operarioId: null, perfil: null,
});

describe('Guards por rol', () => {
  let cargarSesion: jasmine.Spy;
  let logout: jasmine.Spy;
  let router: Router;

  beforeEach(() => {
    cargarSesion = jasmine.createSpy('cargarSesion');
    logout = jasmine.createSpy('logout');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { cargarSesion, logout } }],
    });
    router = TestBed.inject(Router);
    localStorage.clear();
  });

  afterEach(() => localStorage.clear());

  /** Corre un guard y devuelve lo que decidió. */
  function correr(guard: () => unknown): boolean | string {
    let resultado: boolean | UrlTree | undefined;
    TestBed.runInInjectionContext(() => (guard() as Observable<boolean | UrlTree>).subscribe((r) => (resultado = r)));
    return resultado instanceof UrlTree ? router.serializeUrl(resultado) : resultado!;
  }

  const rutaAdmin: Route = { data: { roles: ['admin'] } };

  it('un cliente que escribe rol=admin en localStorage no entra a una ruta de admin', () => {
    localStorage.setItem('rol', 'admin');
    cargarSesion.and.returnValue(of(sesion('cliente')));

    expect(correr(() => rolesMatchGuard(rutaAdmin, []))).toBeFalse();
    expect(correr(() => rolesActivateGuard(rutaAdmin as any, {} as any))).toBe('/cliente-dashboard');
  });

  it('el admin confirmado por el servidor entra', () => {
    cargarSesion.and.returnValue(of(sesion('admin')));
    expect(correr(() => rolesMatchGuard(rutaAdmin, []))).toBeTrue();
    expect(correr(() => rolesActivateGuard(rutaAdmin as any, {} as any))).toBeTrue();
  });

  it('sin sesión confirmada manda al login', () => {
    cargarSesion.and.returnValue(of(null));
    expect(correr(() => rolesMatchGuard(rutaAdmin, []))).toBe('/login');
    expect(correr(() => rolesActivateGuard(rutaAdmin as any, {} as any))).toBe('/login');
  });

  it('el login se muestra sin sesión y, con sesión, manda al inicio del rol', () => {
    cargarSesion.and.returnValue(of(null));
    expect(correr(() => invitadoGuard({}, []))).toBeTrue();

    cargarSesion.and.returnValue(of(sesion('vendedor')));
    expect(correr(() => invitadoGuard({}, []))).toBe('/vendedor-dashboard');
  });

  it('un rol desconocido cierra la sesión y muestra el login', () => {
    cargarSesion.and.returnValue(of(sesion('superusuario')));
    expect(correr(() => invitadoGuard({}, []))).toBeTrue();
    expect(logout).toHaveBeenCalled();
  });
});
