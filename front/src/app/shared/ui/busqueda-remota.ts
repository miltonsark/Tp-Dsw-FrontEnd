import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { ConsultaListado, Listado } from '../models/listado.model';

/**
 * Opciones de un desplegable que se buscan en el backend en vez de cargarse todas de una vez.
 *
 * Al abrir la pantalla se pide solo la primera página (`porPagina` registros) y, cuando la persona
 * escribe en el buscador, se vuelve a pedir con ese texto (esperando a que deje de tipear). Cada
 * pedido cancela al anterior, así una respuesta vieja nunca pisa a la nueva.
 *
 * Lo que ya está elegido en el formulario se mantiene en las opciones aunque la búsqueda actual no lo
 * incluya: si no, el desplegable quedaría en blanco y se perdería la selección.
 */
export class BusquedaRemota<T extends { _id: string }> {
  /** Lo que muestra el desplegable: los elegidos que ya no coinciden con la búsqueda y, después, los resultados. */
  opciones: T[] = [];
  /** Hay un pedido en curso. */
  cargando = false;
  /** El último pedido falló (las opciones anteriores se conservan). */
  error = false;
  /** Texto de la última búsqueda pedida. */
  busqueda = '';
  /** Hay más registros que los que entraron en la página: conviene escribir para acotar. */
  hayMas = false;

  private resultados: T[] = [];
  /** Todo lo que se vio alguna vez (para mostrar el nombre o el precio de lo elegido). */
  private readonly conocidos = new Map<string, T>();
  private readonly escrito$ = new Subject<string>();
  private readonly pedido$ = new Subject<string>();

  /**
   * @param pedir cómo pedir una página al backend (el `listar` del servicio correspondiente)
   * @param destroyRef cancela las suscripciones al destruirse la pantalla
   * @param elegidos ids que hoy tiene elegidos el formulario (se leen cuando llegan resultados)
   * @param porPagina cuántas opciones se piden por vez
   */
  constructor(
    private readonly pedir: (consulta: ConsultaListado) => Observable<Listado<T>>,
    destroyRef: DestroyRef,
    private readonly elegidos: () => (string | null | undefined)[] = () => [],
    readonly porPagina = 20,
  ) {
    this.escrito$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(destroyRef))
      .subscribe((texto) => this.pedido$.next(texto));

    this.pedido$
      .pipe(
        // switchMap descarta el pedido anterior si llega otro; el error se captura adentro para no cortar los siguientes
        switchMap((texto) => {
          this.cargando = true;
          this.error = false;
          this.busqueda = texto;
          return this.pedir({ pagina: 1, porPagina: this.porPagina, busqueda: texto || undefined }).pipe(
            map((respuesta) => ({ respuesta })),
            catchError(() => of({ respuesta: null })),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(({ respuesta }) => {
        this.cargando = false;
        if (!respuesta) {
          this.error = true;
          return;
        }
        this.resultados = respuesta.data ?? [];
        this.hayMas = (respuesta.paginacion?.total ?? this.resultados.length) > this.resultados.length;
        this.guardarConocidos(this.resultados);
        this.armarOpciones();
      });
  }

  /** Pide la primera página con el texto indicado (por defecto, el último buscado). También sirve para reintentar. */
  cargar(texto = this.busqueda): void {
    this.pedido$.next(texto);
  }

  /** Se llama al escribir en el buscador. */
  buscar(texto: string): void {
    this.escrito$.next(texto.trim());
  }

  /** Registra datos que ya se tienen (ej. el cliente de la venta que se edita) para que aparezcan como opción. */
  recordar(items: (T | null | undefined)[]): void {
    this.guardarConocidos(items);
    this.armarOpciones();
  }

  /** Un registro que se vio en alguna búsqueda, aunque ya no esté en las opciones. */
  conocido(id: string | null | undefined): T | undefined {
    return id ? this.conocidos.get(id) : undefined;
  }

  private guardarConocidos(items: (T | null | undefined)[]): void {
    for (const item of items) {
      if (item?._id) this.conocidos.set(item._id, item);
    }
  }

  private armarOpciones(): void {
    const enResultados = new Set(this.resultados.map((r) => r._id));
    const elegidos = [...new Set(this.elegidos())]
      .filter((id): id is string => !!id && !enResultados.has(id))
      .map((id) => this.conocidos.get(id))
      .filter((item): item is T => !!item);
    this.opciones = [...elegidos, ...this.resultados];
  }
}
