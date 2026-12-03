import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { VentaFormComponent } from './venta-form.component';
import { VentasService } from '../../ventas.service';
import { ClientesService } from '../../../clientes/cliente.service';
import { ProductosService } from '../../../productos/producto.service';
import { ServiciosService } from '../../../servicios/servicio.service';
import { VendedoresService } from '../../../vendedores/vendedor.service';
import { AuthService } from '../../../../shared/services/auth.service';
import { NotificacionService } from '../../../../shared/ui/notificacion.service';
import { CampoComponent } from '../../../../shared/ui/campo.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';

registerLocaleData(localeEsAr);

describe('VentaFormComponent', () => {
  let fixture: ComponentFixture<VentaFormComponent>;
  let componente: VentaFormComponent;
  let clientes$: Subject<{ data: unknown[] }>;
  let notificaciones: jasmine.SpyObj<NotificacionService>;

  beforeEach(() => {
    clientes$ = new Subject();
    notificaciones = jasmine.createSpyObj<NotificacionService>('NotificacionService', ['exito', 'error']);

    TestBed.configureTestingModule({
      declarations: [VentaFormComponent],
      imports: [ReactiveFormsModule, CampoComponent, PageHeaderComponent],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-AR' },
        { provide: VentasService, useValue: {} },
        { provide: ClientesService, useValue: { getClientes: () => clientes$ } },
        { provide: ProductosService, useValue: { getProductos: () => of({ data: [] }) } },
        { provide: ServiciosService, useValue: { getServicios: () => of({ data: [] }) } },
        { provide: VendedoresService, useValue: { getVendedores: () => of({ data: [] }) } },
        { provide: AuthService, useValue: { getRol: () => 'admin' } },
        { provide: NotificacionService, useValue: notificaciones },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      ],
    });
    fixture = TestBed.createComponent(VentaFormComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('si fallan las listas con el formulario abierto, avisa', () => {
    clientes$.error(new HttpErrorResponse({ status: 500 }));

    expect(notificaciones.error).toHaveBeenCalledWith('No se pudieron cargar los clientes y productos.');
  });

  it('si se destruye antes de que respondan las listas, no se muestra ningún aviso (suscripción cancelada)', () => {
    fixture.destroy();
    clientes$.error(new HttpErrorResponse({ status: 500 }));

    expect(notificaciones.error).not.toHaveBeenCalled();
  });

  it('si se destruye antes de que respondan las listas, no se cargan los datos', () => {
    fixture.destroy();
    clientes$.next({ data: [{ _id: '1', nombre: 'Ana', apellido: 'Gómez' }] });
    clientes$.complete();

    expect(componente.clientes).toEqual([]);
  });
});

describe('VentaFormComponent: lista de vendedores según el rol', () => {
  let getVendedores: jasmine.Spy;

  function montar(rol: 'admin' | 'vendedor'): ComponentFixture<VentaFormComponent> {
    getVendedores = jasmine.createSpy('getVendedores').and.returnValue(of({ data: [{ _id: 'v1', nombre: 'Ana', apellido: 'Gómez' }] }));
    TestBed.configureTestingModule({
      declarations: [VentaFormComponent],
      imports: [ReactiveFormsModule, CampoComponent, PageHeaderComponent],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-AR' },
        { provide: VentasService, useValue: {} },
        { provide: ClientesService, useValue: { getClientes: () => of({ data: [] }) } },
        { provide: ProductosService, useValue: { getProductos: () => of({ data: [] }) } },
        { provide: ServiciosService, useValue: { getServicios: () => of({ data: [] }) } },
        { provide: VendedoresService, useValue: { getVendedores } },
        { provide: AuthService, useValue: { getRol: () => rol } },
        { provide: NotificacionService, useValue: jasmine.createSpyObj('NotificacionService', ['exito', 'error']) },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      ],
    });
    const fixture = TestBed.createComponent(VentaFormComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('el admin carga la lista de vendedores y puede elegir uno', () => {
    const fixture = montar('admin');

    expect(getVendedores).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.vendedores.length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).querySelector('#vendedorId')).not.toBeNull();
  });

  it('un vendedor no pide la lista de vendedores (el back se la niega) y no ve ese campo', () => {
    const fixture = montar('vendedor');

    expect(getVendedores).not.toHaveBeenCalled();
    expect(fixture.componentInstance.clientes).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).querySelector('#vendedorId')).toBeNull();
  });
});
