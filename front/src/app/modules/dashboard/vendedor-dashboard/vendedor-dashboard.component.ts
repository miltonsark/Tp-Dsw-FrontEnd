import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { formatDate } from '@angular/common';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../shared/services/auth.service';
import { MENU_PERSONAL, Rol } from '../../../shared/auth/roles';
import { Producto } from '../../../shared/models/producto.model';
import { Servicio } from '../../../shared/models/servicio.model';
import { ResumenVentas, Venta } from '../../../shared/models/venta.model';
import { VentasService } from '../../ventas/ventas.service';
import { ProductosService } from '../../productos/producto.service';
import { ServiciosService } from '../../servicios/servicio.service';
import { SolicitudesService } from '../../solicitudes/solicitud.service';

/** Panel de inicio del personal (admin, vendedor y operario). Cada rol ve sus propios indicadores. */
@Component({
  selector: 'app-vendedor-dashboard',
  templateUrl: './vendedor-dashboard.component.html',
  standalone: false,
})
export class VendedorDashboardComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly ventas = inject(VentasService);
  private readonly productos = inject(ProductosService);
  private readonly servicios = inject(ServiciosService);
  private readonly solicitudes = inject(SolicitudesService);
  private readonly destroyRef = inject(DestroyRef);

  /** Cuántos pedidos pendientes se piden y se muestran en el panel (el resto está en Ventas). */
  static readonly PEDIDOS_VISIBLES = 5;
  /** Se considera stock bajo a partir de esta cantidad hacia abajo. */
  private static readonly UMBRAL_STOCK_BAJO = 2;

  readonly rol = this.auth.getRol() ?? '';
  readonly usuario = this.auth.getDecodedTokenPayload()?.['usuario'] ?? '';
  readonly hoy = new Date();
  readonly fecha = formatDate(this.hoy, "EEEE d 'de' MMMM", 'es-AR');
  readonly veVentas = this.rol === 'admin' || this.rol === 'vendedor';
  readonly veSolicitudes = this.rol === 'admin' || this.rol === 'operario';
  readonly accesos = MENU_PERSONAL.filter((i) => i.roles.includes(this.rol as Rol) && i.ruta !== '/vendedor-dashboard');

  /** Indicadores que calcula el backend: no se descargan las ventas para contarlas. */
  resumen: ResumenVentas | null = null;
  /** Los últimos pedidos pendientes (una página corta, no la lista completa). */
  pedidosParaConcretar: Venta[] = [];
  stockBajo: Producto[] = [];
  misServicios: Servicio[] = [];
  /** Solicitudes de servicio pendientes (null mientras carga o si no se pudieron traer). */
  solicitudesPendientes: number | null = null;
  cargando = true;
  error = '';

  ngOnInit(): void {
    this.cargar();
  }

  /** Trae los datos que necesita el rol. También lo usa el botón Reintentar. */
  cargar(): void {
    this.cargando = true;
    this.error = '';

    if (this.veSolicitudes) {
      // Es un indicador accesorio: si falla, el panel sigue funcionando y no se muestra el número
      this.solicitudes.getSolicitudes({ estado: 'pendiente' }).subscribe({
        next: ({ data }) => (this.solicitudesPendientes = data.length),
        error: () => (this.solicitudesPendientes = null),
      });
    }

    if (this.veVentas) {
      // Los totales del mes los calcula el back (si es vendedor, solo con sus ventas) y de los pendientes
      // se trae una página corta: el panel nunca descarga todas las ventas.
      const desde = formatDate(new Date(this.hoy.getFullYear(), this.hoy.getMonth(), 1), 'yyyy-MM-dd', 'es-AR');
      const hasta = formatDate(this.hoy, 'yyyy-MM-dd', 'es-AR');
      forkJoin({
        resumen: this.ventas.resumen({ desde, hasta }),
        pendientes: this.ventas.listar({ pagina: 1, porPagina: VendedorDashboardComponent.PEDIDOS_VISIBLES }, { estado: 'pendiente' }),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: ({ resumen, pendientes }) => {
            this.resumen = resumen.data;
            this.pedidosParaConcretar = pendientes.data;
            this.cargando = false;
          },
          error: () => {
            this.error = 'No se pudieron cargar las ventas.';
            this.cargando = false;
          },
        });
    }

    if (this.rol === 'admin') {
      this.productos.getProductos().subscribe({
        next: ({ data }) => {
          this.stockBajo = data
            .filter((p) => p.stock <= VendedorDashboardComponent.UMBRAL_STOCK_BAJO)
            .sort((a, b) => a.stock - b.stock);
        },
        error: () => {
          this.error ||= 'No se pudo cargar el stock de los productos.';
        },
      });
    }

    if (this.rol === 'operario') {
      this.servicios.getServicios({ operarioId: this.auth.getOperarioId() ?? '' }).subscribe({
        next: ({ data }) => {
          this.misServicios = data;
          this.cargando = false;
        },
        error: () => {
          this.error = 'No se pudieron cargar tus servicios.';
          this.cargando = false;
        },
      });
    }
  }
}
