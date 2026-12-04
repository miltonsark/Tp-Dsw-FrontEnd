import { Component, Input } from '@angular/core';
import { BusquedaRemota } from './busqueda-remota';

/**
 * Buscador que va arriba de un desplegable cuyas opciones se piden al backend.
 *   <app-buscador-opciones idInput="buscar-cliente" recurso="clientes" [busqueda]="clientesBusq" />
 * Avisa mientras busca, si falló (con botón para reintentar) y cuando hay más resultados que los mostrados.
 */
@Component({
  selector: 'app-buscador-opciones',
  standalone: true,
  template: `
    <input type="search" class="form-control mb-1" autocomplete="off"
           [id]="idInput" [placeholder]="placeholder" [attr.aria-label]="'Buscar entre los ' + recurso"
           (input)="busqueda.buscar($any($event.target).value)">
    <div class="form-text mb-2" role="status" aria-live="polite">
      @if (busqueda.error) {
        <span class="text-danger">No se pudieron cargar los {{ recurso }}.</span>
        <button type="button" class="btn btn-link btn-sm p-0 ms-1 align-baseline" (click)="busqueda.cargar()">Reintentar</button>
      } @else if (busqueda.cargando) {
        Buscando…
      } @else if (busqueda.hayMas) {
        Se muestran los primeros {{ busqueda.porPagina }}: escribí para acotar la búsqueda.
      }
    </div>
  `,
})
export class BuscadorOpcionesComponent {
  @Input({ required: true }) busqueda!: BusquedaRemota<{ _id: string }>;
  /** Plural del recurso, para los mensajes ("clientes", "productos"). */
  @Input({ required: true }) recurso = '';
  /** id del campo de texto (para asociarle una etiqueta visible con `for`). */
  @Input({ required: true }) idInput = '';
  @Input() placeholder = 'Buscar…';
}
