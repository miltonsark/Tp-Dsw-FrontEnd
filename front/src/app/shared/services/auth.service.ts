import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, finalize, map, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Cliente } from '../models/cliente.model';

/** Respuesta de POST /usuarios/login, tal como la devuelve el back. */
export interface LoginResponse {
  message: string;
  token: string;
  data: {
    usuarioId: string;
    usuario: string;
    rol: string;
    clienteId: string | null;
    vendedorId: string | null;
    operarioId: string | null;
  };
}

/**
 * Sesión confirmada por el servidor (GET /usuarios/me). Es la única fuente del rol y de los
 * perfiles: lo que quede guardado en el navegador nunca habilita pantallas ni acciones.
 */
export interface Sesion {
  usuarioId: string;
  usuario: string;
  rol: string;
  clienteId: string | null;
  vendedorId: string | null;
  operarioId: string | null;
  perfil: string | null;
}

/** Datos que versiones anteriores guardaban en localStorage: se borran al cerrar sesión. */
const CLAVES_VIEJAS = ['rol', 'usuarioId', 'clienteId', 'vendedorId', 'operarioId'];

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private usuariosApiUrl = `${environment.apiUrl}/usuarios`;
  private clientesApiUrl = `${environment.apiUrl}/clientes`;

  constructor(private http: HttpClient) { }

  // Método para hacer login
  login(usuario: string, contraseña: string): Observable<LoginResponse> {
    const body = { usuario, contraseña };
    return this.http.post<LoginResponse>(`${this.usuariosApiUrl}/login`, body);
  }

  // Guardar el token en el localStorage
  saveToken(token: string): void {
    localStorage.setItem('token', token);
    // Un token nuevo es otra sesión: hay que volver a pedirla al servidor
    this.sesionActual.set(null);
    this.sesionEnCamino = null;
  }

  // Obtener el token desde el localStorage
  getToken(): string | null {
    return localStorage.getItem('token');
  }

  /** Sesión confirmada por el servidor, en memoria (se pierde al recargar y se vuelve a pedir). */
  private readonly sesionActual = signal<Sesion | null>(null);
  readonly sesion = this.sesionActual.asReadonly();
  /** Pedido a /usuarios/me en curso: si dos guards preguntan a la vez, se hace uno solo. */
  private sesionEnCamino: Observable<Sesion | null> | null = null;

  // Cerrar sesión: se borra el token, el carrito y la sesión en memoria
  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('carrito');
    CLAVES_VIEJAS.forEach((clave) => localStorage.removeItem(clave));
    this.sesionActual.set(null);
    this.sesionEnCamino = null;
  }

  /**
   * Hay sesión si existe un token y no está vencido (campo exp del JWT).
   * Si venció, se borran los datos guardados para que la app abra el login.
   * El payload solo se lee para saber si venció: nunca para dar permisos.
   */
  isAuthenticated(): boolean {
    if (!this.getToken()) {
      return false;
    }

    const exp = this.getDecodedTokenPayload()?.['exp'];
    if (typeof exp === 'number' && exp * 1000 <= Date.now()) {
      this.logout();
      return false;
    }
    return true;
  }

  /**
   * Sesión actual según el servidor. Sin token devuelve null. Si ya está en memoria la devuelve;
   * si no, la pide a GET /usuarios/me (por ejemplo, después de recargar la página).
   * Si el servidor no la confirma (cuenta desactivada, token inválido, sin conexión),
   * cierra la sesión y devuelve null: ante la duda, no se habilita nada.
   */
  cargarSesion(): Observable<Sesion | null> {
    if (!this.isAuthenticated()) {
      return of(null);
    }
    const actual = this.sesionActual();
    if (actual) {
      return of(actual);
    }
    if (!this.sesionEnCamino) {
      this.sesionEnCamino = this.http.get<{ data: Sesion }>(`${this.usuariosApiUrl}/me`).pipe(
        map((respuesta) => respuesta.data),
        tap((sesion) => this.sesionActual.set(sesion)),
        catchError(() => {
          this.logout();
          return of(null);
        }),
        finalize(() => (this.sesionEnCamino = null)),
        shareReplay(1),
      );
    }
    return this.sesionEnCamino;
  }

  getRol(): string | null {
    return this.sesionActual()?.rol ?? null;
  }

  getUsuarioId(): string | null {
    return this.sesionActual()?.usuarioId ?? null;
  }

  getClienteId(): string | null {
    return this.sesionActual()?.clienteId ?? null;
  }

  getVendedorId(): string | null {
    return this.sesionActual()?.vendedorId ?? null;
  }

  getOperarioId(): string | null {
    return this.sesionActual()?.operarioId ?? null;
  }

  getDecodedTokenPayload(): Record<string, any> | null {
    const token = this.getToken();
    if (!token) {
      return null;
    }

    try {
      const payload = token.split('.')[1];
      if (!payload) {
        return null;
      }

      const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = atob(normalized);
      return JSON.parse(decoded);
    } catch {
      return null;
    }
  }

  /**
   * Ficha del cliente de la sesión. Si la sesión no es de un cliente, el error llega por el
   * Observable (como cualquier otro error de un pedido), nunca como una excepción al llamar.
   */
  obtenerCliente(): Observable<{ data: Cliente }> {
    const clienteId = this.getClienteId();
    if (!clienteId) {
      return throwError(() => new Error('No hay un cliente en la sesión'));
    }
    return this.http.get<{ data: Cliente }>(`${this.clientesApiUrl}/${clienteId}`);  // El token se agrega desde el interceptor
  }
}
