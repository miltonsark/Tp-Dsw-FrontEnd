import { Component, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ClientesService } from '../../cliente.service';
import { LocalidadesService } from '../../../localidades/localidad.service';
import { Cliente } from '../../../../shared/models/cliente.model';
import { Localidad } from '../../../../shared/models/localidad.model';
import { ListadoBase } from '../../../../shared/ui/listado-base';
import { AuthService } from '../../../../shared/services/auth.service';
import { ConsultaListado } from '../../../../shared/models/listado.model';

@Component({
  selector: 'app-clientes-list',
  templateUrl: './clientes-list.component.html',
  standalone: false,
})
export class ClientesListComponent extends ListadoBase<Cliente> implements OnInit {
  private readonly servicio = inject(ClientesService);
  private readonly localidadesService = inject(LocalidadesService);
  private readonly rol = inject(AuthService).getRol();
  protected readonly recurso = 'clientes';

  localidades: Localidad[] = [];
  localidadId = '';

  // Permisos según la matriz del backend
  readonly puedeEditar = this.rol === 'admin' || this.rol === 'vendedor';
  readonly puedeEliminar = this.rol === 'admin';

  override ngOnInit(): void {
    super.ngOnInit();
    this.localidadesService.getLocalidades().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => (this.localidades = [...(r.data ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre))),
      error: () => (this.localidades = []),
    });
  }

  /** Filtro por localidad: lo resuelve el backend (GET /clientes?localidadId=...). */
  filtrarPorLocalidad(id: string): void {
    this.localidadId = id;
    this.irAPrimeraPagina();
  }

  protected cargar$(consulta: ConsultaListado) { return this.servicio.listar(consulta, { localidadId: this.localidadId }); }
  protected eliminar$(id: string) { return this.servicio.deleteCliente(id); }
  protected descripcion(c: Cliente) { return `al cliente ${c.nombre} ${c.apellido}`; }
}
