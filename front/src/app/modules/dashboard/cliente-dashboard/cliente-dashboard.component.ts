import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../shared/services/auth.service';
import { Venta } from '../../../shared/models/venta.model';
import { totalVenta } from '../../../shared/utils/venta';
import { CarritoService } from '../../../shared/services/carrito.service';
import { VentasService } from '../../ventas/ventas.service';

/** Inicio del cliente: accesos al catálogo y servicios, y sus últimos pedidos. */
@Component({
  selector: 'app-cliente-dashboard',
  templateUrl: './cliente-dashboard.component.html',
  standalone: false,
})
export class ClienteDashboardComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly ventas = inject(VentasService);
  private readonly destroyRef = inject(DestroyRef);
  readonly carrito = inject(CarritoService);

  readonly usuario = this.auth.getDecodedTokenPayload()?.['usuario'] ?? '';
  readonly total = totalVenta;

  /** Cuántos pedidos se muestran en el inicio (el resto está en "Mis compras"). */
  static readonly PEDIDOS_VISIBLES = 3;

  recientes: Venta[] = [];
  cargando = true;
  error = '';

  ngOnInit(): void {
    this.cargar();
  }

  /**
   * Pide solo los últimos pedidos (el back los devuelve de más nuevo a más viejo y únicamente los del
   * cliente que inició sesión), en vez de bajar todo el historial. También lo usa Reintentar.
   */
  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.ventas
      .listar({ pagina: 1, porPagina: ClienteDashboardComponent.PEDIDOS_VISIBLES })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data }) => {
          this.recientes = data;
          this.cargando = false;
        },
        error: () => {
          this.error = 'No se pudieron cargar tus pedidos.';
          this.cargando = false;
        },
      });
  }

  /** Cantidad de unidades pedidas en una venta. */
  unidades(venta: Venta): number {
    return (venta.items ?? []).reduce((suma, item) => suma + item.cantidad, 0);
  }
}
