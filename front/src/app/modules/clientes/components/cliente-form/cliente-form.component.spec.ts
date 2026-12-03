import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, RouterModule, provideRouter } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { ClienteFormComponent } from './cliente-form.component';
import { ClientesService } from '../../cliente.service';
import { LocalidadesService } from '../../../localidades/localidad.service';
import { NotificacionService } from '../../../../shared/ui/notificacion.service';
import { CampoComponent } from '../../../../shared/ui/campo.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';

describe('ClienteFormComponent', () => {
  let fixture: ComponentFixture<ClienteFormComponent>;
  let componente: ClienteFormComponent;
  let localidades$: Subject<{ data: { _id: string; nombre: string }[] }>;
  let notificaciones: jasmine.SpyObj<NotificacionService>;

  beforeEach(() => {
    localidades$ = new Subject();
    notificaciones = jasmine.createSpyObj<NotificacionService>('NotificacionService', ['exito', 'error']);

    TestBed.configureTestingModule({
      declarations: [ClienteFormComponent],
      imports: [ReactiveFormsModule, RouterModule, CampoComponent, PageHeaderComponent],
      providers: [
        provideRouter([]),
        { provide: ClientesService, useValue: {} },
        { provide: LocalidadesService, useValue: { getLocalidades: () => localidades$ } },
        { provide: NotificacionService, useValue: notificaciones },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      ],
    });
    fixture = TestBed.createComponent(ClienteFormComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('carga las localidades ordenadas por nombre', () => {
    localidades$.next({ data: [{ _id: '2', nombre: 'Rosario' }, { _id: '1', nombre: 'Arroyo' }] });
    expect(componente.localidades.map((l) => l.nombre)).toEqual(['Arroyo', 'Rosario']);
  });

  it('si se destruye antes de que respondan las localidades, no se muestra ningún aviso (suscripción cancelada)', () => {
    fixture.destroy();
    localidades$.error(new HttpErrorResponse({ status: 500 }));

    expect(notificaciones.error).not.toHaveBeenCalled();
    expect(componente.errorLocalidades).toBe('');
  });

  it('si las localidades fallan con el formulario abierto, avisa y deja guardar sin elegir una', () => {
    localidades$.error(new HttpErrorResponse({ status: 500 }));

    expect(componente.errorLocalidades).toContain('Podés guardar el cliente sin elegir una');
    expect(notificaciones.error).toHaveBeenCalled();
  });
});
