import { DestroyRef, Directive, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { ConfirmacionService } from './confirmacion.service';
import { NotificacionService } from './notificacion.service';
import { mensajeDeErrorHttp } from '../utils/errores';
import { ConsultaListado, Listado } from '../models/listado.model';

/**
 * Comportamiento común de las pantallas de listado (patrón Template Method):
 * cargar, buscar por texto, paginar y eliminar con confirmación.
 *
 * La búsqueda y la paginación las resuelve el backend: se pide solo la página que se muestra
 * (`?pagina=2&porPagina=10&busqueda=...`) y la respuesta trae el total. Así la pantalla no
 * descarga todos los registros, por muchos que haya.
 *
 * Cada listado concreto solo define cómo pedir una página, cómo eliminar y cómo nombrar un registro.
 */
@Directive()
export abstract class ListadoBase<T extends { _id: string }> implements OnInit {
  protected readonly confirmacion = inject(ConfirmacionService);
  protected readonly notificaciones = inject(NotificacionService);
  /** Para cancelar las suscripciones que se abren fuera del constructor (ej. en ngOnInit). */
  protected readonly destroyRef = inject(DestroyRef);

  /** Registros de la página actual (tal como los devolvió el backend). */
  items: T[] = [];
  /** Lo que muestra la tabla: la página actual. */
  visibles: T[] = [];
  cargando = true;
  error = '';
  busqueda = '';
  pagina = 1;
  readonly porPagina = 10;
  totalPaginas = 1;
  /** Cuántos registros coinciden con la búsqueda y los filtros (en todas las páginas). */
  totalRegistros = 0;
  eliminandoId: string | null = null;

  /** Cada pedido de recarga cancela el anterior: una respuesta vieja nunca pisa a la nueva. */
  private readonly recarga$ = new Subject<void>();
  /** Lo que se escribe en el buscador: se espera a que el usuario deje de tipear para pedir. */
  private readonly busqueda$ = new Subject<string>();

  /** Pide una página al backend (con los filtros propios de cada listado). */
  protected abstract cargar$(consulta: ConsultaListado): Observable<Listado<T>>;
  /** Elimina un registro en el backend. */
  protected abstract eliminar$(id: string): Observable<unknown>;
  /** Cómo se nombra el registro en los mensajes, ej. "el cliente Juan Pérez". */
  protected abstract descripcion(item: T): string;
  /** Nombre del recurso en plural para los mensajes, ej. "clientes". */
  protected abstract readonly recurso: string;

  constructor() {
    this.recarga$
      .pipe(
        // switchMap descarta el pedido anterior si llega otra recarga (ej. el usuario cambia de página rápido).
        // El error se captura adentro para que un fallo no corte las recargas siguientes.
        switchMap(() =>
          this.cargar$(this.consulta()).pipe(
            map((respuesta) => ({ respuesta, fallo: null as HttpErrorResponse | null })),
            catchError((fallo: HttpErrorResponse) => of({ respuesta: null, fallo })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ respuesta, fallo }) => {
        if (respuesta) {
          this.mostrar(respuesta);
          return;
        }
        this.cargando = false;
        this.mostrar({ data: [] });
        this.error = mensajeDeErrorHttp(fallo, `No se pudo cargar el listado de ${this.recurso}.`);
      });

    this.busqueda$
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe(() => this.irAPrimeraPagina());
  }

  ngOnInit(): void {
    this.recargar();
  }

  /** Vuelve a pedir la página actual (también lo usa el botón Reintentar). */
  recargar(): void {
    this.cargando = true;
    this.error = '';
    this.recarga$.next();
  }

  /** Se llama al escribir en el buscador. */
  buscar(texto: string): void {
    this.busqueda = texto;
    this.busqueda$.next(texto.trim());
  }

  cambiarPagina(pagina: number): void {
    this.pagina = pagina;
    this.recargar();
  }

  /** Para los filtros propios de cada listado (estado, fechas...): cambian el resultado, se vuelve a la página 1. */
  protected irAPrimeraPagina(): void {
    this.pagina = 1;
    this.recargar();
  }

  confirmarEliminar(item: T): void {
    this.confirmacion
      .confirmar({
        titulo: 'Confirmar eliminación',
        mensaje: `¿Eliminar ${this.descripcion(item)}? Esta acción no se puede deshacer.`,
        textoConfirmar: 'Eliminar',
        peligro: true,
      })
      .subscribe((confirmado) => {
        if (!confirmado) return;
        this.eliminandoId = item._id;
        this.eliminar$(item._id).subscribe({
          next: () => {
            this.eliminandoId = null;
            // Se saca de la vista enseguida y se vuelve a pedir la página: así entra el siguiente registro y se actualiza el total
            this.items = this.items.filter((i) => i._id !== item._id);
            this.actualizarVista();
            this.notificaciones.exito(`Se eliminó ${this.descripcion(item)}.`);
            this.recargar();
          },
          error: (err: HttpErrorResponse) => {
            this.eliminandoId = null;
            // El backend explica por qué no se puede (ej. 409 "tiene ventas asociadas").
            // El 403 ya lo avisa el interceptor.
            if (err.status !== 403) {
              this.notificaciones.error(mensajeDeErrorHttp(err, `No se pudo eliminar ${this.descripcion(item)}.`));
            }
          },
        });
      });
  }

  /** Refleja en la tabla un cambio hecho en `items` (ej. una fila que se activó). */
  protected actualizarVista(): void {
    this.visibles = this.items;
  }

  private consulta(): ConsultaListado {
    return { pagina: this.pagina, porPagina: this.porPagina, busqueda: this.busqueda.trim() || undefined };
  }

  private mostrar(respuesta: Listado<T>): void {
    const paginacion = respuesta.paginacion;
    // Si la página quedó vacía (ej. se borró el último de la última página), se pasa a la anterior
    if (paginacion && respuesta.data.length === 0 && this.pagina > 1 && paginacion.total > 0) {
      this.pagina = paginacion.totalPaginas;
      this.recarga$.next();
      return;
    }
    this.cargando = false;
    this.items = respuesta.data ?? [];
    this.totalRegistros = paginacion?.total ?? this.items.length;
    this.totalPaginas = paginacion?.totalPaginas ?? 1;
    this.actualizarVista();
  }
}
