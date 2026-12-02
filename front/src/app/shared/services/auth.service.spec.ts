import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService, Sesion } from './auth.service';
import { environment } from '../../../environments/environment';

/** Arma un JWT de prueba (la firma no se valida en el front). */
function tokenDePrueba(payload: Record<string, unknown>): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256' })}.${b64(payload)}.firma`;
}

const ahora = Math.floor(Date.now() / 1000);
const URL_ME = `${environment.apiUrl}/usuarios/me`;
const sesionCliente: Sesion = {
  usuarioId: 'u1', usuario: 'juan', rol: 'cliente', clienteId: 'c1', vendedorId: null, operarioId: null, perfil: 'Pérez, Juan',
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  describe('isAuthenticated', () => {
    it('sin token no hay sesión', () => {
      expect(service.isAuthenticated()).toBeFalse();
    });

    it('con un token vigente hay sesión', () => {
      service.saveToken(tokenDePrueba({ rol: 'admin', exp: ahora + 3600 }));
      expect(service.isAuthenticated()).toBeTrue();
    });

    it('con un token vencido no hay sesión y se borran los datos guardados', () => {
      service.saveToken(tokenDePrueba({ rol: 'admin', exp: ahora - 10 }));
      localStorage.setItem('carrito', '[]');

      expect(service.isAuthenticated()).toBeFalse();
      expect(service.getToken()).toBeNull();
      expect(localStorage.getItem('carrito')).toBeNull();
    });
  });

  describe('sesión confirmada por el servidor', () => {
    beforeEach(() => service.saveToken(tokenDePrueba({ exp: ahora + 3600 })));

    it('el rol y los perfiles salen de GET /usuarios/me, no de localStorage', () => {
      // Lo que alguien escriba a mano en el navegador no cuenta
      localStorage.setItem('rol', 'admin');
      localStorage.setItem('clienteId', 'otro');
      expect(service.getRol()).toBeNull();

      let recibida: Sesion | null = null;
      service.cargarSesion().subscribe((s) => (recibida = s));
      http.expectOne(URL_ME).flush({ data: sesionCliente });

      expect(recibida!).toEqual(sesionCliente);
      expect(service.getRol()).toBe('cliente');
      expect(service.getClienteId()).toBe('c1');
      expect(service.getUsuarioId()).toBe('u1');
      expect(service.getVendedorId()).toBeNull();
    });

    it('pide la sesión una sola vez aunque la pidan varios a la vez, y después la toma de memoria', () => {
      const respuestas: (Sesion | null)[] = [];
      service.cargarSesion().subscribe((s) => respuestas.push(s));
      service.cargarSesion().subscribe((s) => respuestas.push(s));
      http.expectOne(URL_ME).flush({ data: sesionCliente });

      service.cargarSesion().subscribe((s) => respuestas.push(s));
      http.expectNone(URL_ME);
      expect(respuestas.length).toBe(3);
      expect(respuestas.every((s) => s?.rol === 'cliente')).toBeTrue();
    });

    it('si el servidor no confirma la sesión, la cierra y devuelve null', () => {
      let recibida: Sesion | null | undefined;
      service.cargarSesion().subscribe((s) => (recibida = s));
      http.expectOne(URL_ME).flush({ message: 'Tu usuario fue desactivado' }, { status: 401, statusText: 'Unauthorized' });

      expect(recibida).toBeNull();
      expect(service.getToken()).toBeNull();
      expect(service.getRol()).toBeNull();
    });

    it('sin token no pregunta al servidor', () => {
      service.logout();
      let recibida: Sesion | null | undefined;
      service.cargarSesion().subscribe((s) => (recibida = s));
      http.expectNone(URL_ME);
      expect(recibida).toBeNull();
    });

    it('logout borra la sesión en memoria y los datos que guardaban versiones anteriores', () => {
      service.cargarSesion().subscribe();
      http.expectOne(URL_ME).flush({ data: sesionCliente });
      localStorage.setItem('rol', 'cliente');

      service.logout();

      expect(service.getRol()).toBeNull();
      expect(localStorage.getItem('rol')).toBeNull();
    });

    it('un token nuevo obliga a pedir la sesión otra vez', () => {
      service.cargarSesion().subscribe();
      http.expectOne(URL_ME).flush({ data: sesionCliente });

      service.saveToken(tokenDePrueba({ exp: ahora + 3600 }));
      expect(service.getRol()).toBeNull();
      service.cargarSesion().subscribe();
      http.expectOne(URL_ME).flush({ data: { ...sesionCliente, rol: 'vendedor', clienteId: null, vendedorId: 'v1' } });
      expect(service.getRol()).toBe('vendedor');
    });
  });

  describe('obtenerCliente', () => {
    beforeEach(() => service.saveToken(tokenDePrueba({ exp: ahora + 3600 })));

    it('sin cliente en la sesión, el error llega por el Observable y no como excepción', () => {
      let error: Error | undefined;
      expect(() => service.obtenerCliente().subscribe({ error: (e) => (error = e) })).not.toThrow();
      expect(error?.message).toBe('No hay un cliente en la sesión');
      http.expectNone(() => true);
    });

    it('con la sesión de un cliente pide su ficha', () => {
      service.cargarSesion().subscribe();
      http.expectOne(URL_ME).flush({ data: sesionCliente });

      let nombre = '';
      service.obtenerCliente().subscribe(({ data }) => (nombre = data.nombre));
      http.expectOne(`${environment.apiUrl}/clientes/c1`).flush({ data: { _id: 'c1', nombre: 'Juan' } });
      expect(nombre).toBe('Juan');
    });
  });
});
