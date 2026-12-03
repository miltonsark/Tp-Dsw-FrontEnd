import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Cliente } from '../../shared/models/cliente.model';
import { VentaPayload } from '../../shared/models/venta.model';
import { AuthService } from '../../shared/services/auth.service';
import { CarritoService } from '../../shared/services/carrito.service';
import { ConfirmacionService } from '../../shared/ui/confirmacion.service';
import { NotificacionService } from '../../shared/ui/notificacion.service';
import { mensajeDeErrorHttp } from '../../shared/utils/errores';
import { ProductosService } from '../productos/producto.service';
import { VentasService } from '../ventas/ventas.service';

/** Pantalla "Tu pedido": el cliente revisa las cantidades y envía el pedido, que queda pendiente. */
@Component({
  selector: 'app-confirmar-compra',
  templateUrl: './confirmar-compra.component.html',
  standalone: false,
})
export class ConfirmarCompraComponent implements OnInit {
  /** Público: la plantilla lee los productos, las cantidades y el total directamente. */
  readonly carrito = inject(CarritoService);
  private readonly ventas = inject(VentasService);
  private readonly productos = inject(ProductosService);
  private readonly auth = inject(AuthService);
  private readonly notificaciones = inject(NotificacionService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  cliente: Cliente | null = null;
  enviando = false;
  errorServidor = '';
  /** Mientras se piden los precios y el stock de hoy no se puede enviar: el pedido podría tener datos viejos. */
  readonly actualizandoPrecios = signal(false);
  /** Si no se pudieron traer, tampoco se envía (con precios sin confirmar) hasta reintentar. */
  readonly errorPrecios = signal(false);

  ngOnInit(): void {
    this.actualizarPrecios();

    // Solo un cliente tiene ficha para mostrar (si no, obtenerCliente() avisaría el error por el Observable)
    if (this.auth.getClienteId()) {
      this.auth.obtenerCliente().subscribe({
        next: (respuesta) => (this.cliente = respuesta.data),
        // Los datos del cliente son informativos: si no llegan, igual se puede enviar el pedido
        error: () => {},
      });
    }
  }

  /**
   * Lo guardado en el navegador puede estar viejo: se ajusta al precio y stock de hoy.
   * Hasta que responda no se puede enviar el pedido; si falla, se avisa y se puede reintentar.
   */
  actualizarPrecios(): void {
    this.actualizandoPrecios.set(true);
    this.errorPrecios.set(false);
    this.productos.getProductos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        if (this.carrito.actualizarProductos(data)) {
          this.notificaciones.info('Actualizamos tu pedido: cambió el precio o el stock de algún producto.');
        }
        this.actualizandoPrecios.set(false);
      },
      error: () => {
        this.actualizandoPrecios.set(false);
        this.errorPrecios.set(true);
        this.notificaciones.error('No pudimos actualizar los precios y el stock. Reintentá antes de enviar el pedido.');
      },
    });
  }

  /** Envía el pedido con las cantidades reales. El back toma el cliente del token y lo deja pendiente. */
  enviar(): void {
    if (this.enviando || this.actualizandoPrecios() || this.errorPrecios() || this.carrito.unidades() === 0) return;
    this.enviando = true;
    this.errorServidor = '';

    const pedido: VentaPayload = {
      items: this.carrito.items().map((i) => ({ productoId: i.producto._id, cantidad: i.cantidad })),
    };

    this.ventas.crearVenta(pedido).subscribe({
      next: ({ data, notificacion }) => {
        this.carrito.vaciar();
        this.notificaciones.exito(
          notificacion?.estado === 'enviado'
            ? `Enviamos tu pedido. Te mandamos el detalle a ${notificacion.para} y un vendedor se va a comunicar con vos para confirmarlo.`
            : 'Enviamos tu pedido. Un vendedor se va a comunicar con vos para confirmarlo.',
        );
        this.router.navigate(['/ventas', data._id]);
      },
      error: (err: HttpErrorResponse) => {
        this.enviando = false;
        this.errorServidor = mensajeDeErrorHttp(err, 'No se pudo enviar el pedido. Intentá de nuevo.');
      },
    });
  }

  vaciar(): void {
    this.confirmacion
      .confirmar({
        titulo: 'Vaciar pedido',
        mensaje: '¿Querés quitar todos los productos de tu pedido?',
        textoConfirmar: 'Vaciar',
        peligro: true,
      })
      .subscribe((confirmado) => {
        if (confirmado) this.carrito.vaciar();
      });
  }
}
