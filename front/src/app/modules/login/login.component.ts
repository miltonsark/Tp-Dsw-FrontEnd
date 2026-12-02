import { Component } from '@angular/core';
import { AuthService, LoginResponse } from '../../shared/services/auth.service';
import { Router } from '@angular/router';
import { EMPTY, finalize, switchMap } from 'rxjs';
import { rutaInicio } from '../../shared/auth/roles';
import { mensajeDeErrorHttp } from '../../shared/utils/errores';

const MENSAJE_USUARIO_DESACTIVADO = 'Tu usuario está desactivado. Consultá con un administrador.';
const MENSAJE_SESION_FALLIDA = 'No pudimos iniciar tu sesión. Probá de nuevo en unos minutos.';

@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.css'],
    standalone: false
})
export class LoginComponent {

  usuario: string = '';
  contrasena: string = '';
  errorMessage: string = '';
  /** Mientras espera la respuesta, el botón queda deshabilitado para no enviar dos veces. */
  enviando = false;
  /** Muestra la contraseña en texto plano mientras se escribe (el "ojito"). */
  verContrasena = false;

  constructor(private authService: AuthService, private router: Router) { }

  alternarContrasena(): void {
    this.verContrasena = !this.verContrasena;
  }

  onLogin(): void {
    if (this.enviando) return;
    this.errorMessage = '';
    this.enviando = true;

    this.authService.login(this.usuario, this.contrasena).pipe(
      switchMap((response: LoginResponse | any) => {
        const token = response?.token ?? response?.data?.token;
        if (!token) {
          this.errorMessage = MENSAJE_SESION_FALLIDA;
          return EMPTY;
        }
        if (response?.data?.activo === false) {
          this.errorMessage = MENSAJE_USUARIO_DESACTIVADO;
          return EMPTY;
        }

        // El rol y los perfiles los confirma el servidor (GET /usuarios/me); no se guardan en el navegador
        this.authService.saveToken(token);
        return this.authService.cargarSesion();
      }),
      finalize(() => (this.enviando = false)),
    ).subscribe({
      next: (sesion) => {
        if (!sesion) {
          this.errorMessage = MENSAJE_SESION_FALLIDA;
          return;
        }
        this.router.navigate([rutaInicio(sesion.rol)]);
      },
      error: (error) => {
        if (error?.status === 403) {
          this.errorMessage = MENSAJE_USUARIO_DESACTIVADO;
          return;
        }

        this.errorMessage = mensajeDeErrorHttp(error, 'Usuario o contraseña incorrectos');
      }
    });
  }
}
