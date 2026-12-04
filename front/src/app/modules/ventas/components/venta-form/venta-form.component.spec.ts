import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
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
import { BuscadorOpcionesComponent } from '../../../../shared/ui/buscador-opciones.component';

registerLocaleData(localeEsAr);

const cliente = (_id: string, apellido: string, nombre = 'Ana') => ({ _id, apellido, nombre });
const producto = (_id: string, nombre: string, importe_venta = 1000, stock = 10) => ({ _id, nombre, importe_venta, stock });

interface Servicios {
  listarClientes: jasmine.Spy;
  listarProductos: jasmine.Spy;
  listarServicios: jasmine.Spy;
  listarVendedores: jasmine.Spy;
  getVenta: jasmine.Spy;
}

/** Arma el formulario con servicios simulados; ninguno tiene getX() de lista completa: si el form la pidiera, el test fallaría. */
function montar(opciones: {
  rol?: 'admin' | 'vendedor';
  clientes?: unknown;
  productos?: unknown;
  servicios?: unknown;
  vendedores?: unknown;
  idVenta?: string | null;
  venta?: unknown;
} = {}): { fixture: ComponentFixture<VentaFormComponent>; servicios: Servicios; notificaciones: jasmine.SpyObj<NotificacionService> } {
  const servicios: Servicios = {
    listarClientes: jasmine.createSpy('listarClientes').and.returnValue(opciones.clientes ?? of({ data: [] })),
    listarProductos: jasmine.createSpy('listarProductos').and.returnValue(opciones.productos ?? of({ data: [] })),
    listarServicios: jasmine.createSpy('listarServicios').and.returnValue(opciones.servicios ?? of({ data: [] })),
    listarVendedores: jasmine.createSpy('listarVendedores').and.returnValue(opciones.vendedores ?? of({ data: [] })),
    getVenta: jasmine.createSpy('getVenta').and.returnValue(of({ data: opciones.venta })),
  };
  const notificaciones = jasmine.createSpyObj<NotificacionService>('NotificacionService', ['exito', 'error']);
  TestBed.configureTestingModule({
    declarations: [VentaFormComponent],
    imports: [ReactiveFormsModule, CampoComponent, PageHeaderComponent, BuscadorOpcionesComponent],
    providers: [
      provideRouter([]),
      { provide: LOCALE_ID, useValue: 'es-AR' },
      { provide: VentasService, useValue: { getVenta: servicios.getVenta } },
      { provide: ClientesService, useValue: { listar: servicios.listarClientes } },
      { provide: ProductosService, useValue: { listar: servicios.listarProductos } },
      { provide: ServiciosService, useValue: { listar: servicios.listarServicios } },
      { provide: VendedoresService, useValue: { listar: servicios.listarVendedores } },
      { provide: AuthService, useValue: { getRol: () => opciones.rol ?? 'admin' } },
      { provide: NotificacionService, useValue: notificaciones },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => opciones.idVenta ?? null } } } },
    ],
  });
  const fixture = TestBed.createComponent(VentaFormComponent);
  fixture.detectChanges();
  return { fixture, servicios, notificaciones };
}

const html = (fixture: ComponentFixture<VentaFormComponent>) => fixture.nativeElement as HTMLElement;
const opcionesDe = (fixture: ComponentFixture<VentaFormComponent>, selector: string) =>
  Array.from(html(fixture).querySelectorAll(`${selector} option`)).map((o) => (o as HTMLOptionElement).value);

describe('VentaFormComponent: carga acotada de los desplegables', () => {
  it('al abrirse pide solo la primera página de cada lista (20 registros), no todo el catálogo', () => {
    const { servicios } = montar();
    const primeraPagina = { pagina: 1, porPagina: 20, busqueda: undefined };

    expect(servicios.listarClientes).toHaveBeenCalledOnceWith(primeraPagina);
    expect(servicios.listarProductos).toHaveBeenCalledOnceWith(primeraPagina);
    expect(servicios.listarServicios).toHaveBeenCalledOnceWith(primeraPagina);
    expect(servicios.listarVendedores).toHaveBeenCalledOnceWith(primeraPagina);
  });

  it('muestra como opciones lo que devolvió cada página', () => {
    const { fixture } = montar({
      clientes: of({ data: [cliente('c1', 'Gómez'), cliente('c2', 'Pérez')] }),
      productos: of({ data: [producto('p1', 'Arado'), producto('p2', 'Tractor')] }),
      servicios: of({ data: [{ _id: 's1', descripcion: 'Service', importe_por_hora: 500 }] }),
    });

    expect(opcionesDe(fixture, '#clienteId')).toEqual(['', 'c1', 'c2']);
    expect(opcionesDe(fixture, '#producto-0')).toEqual(['', 'p1', 'p2']);
    expect(html(fixture).querySelectorAll('input[type="checkbox"]').length).toBe(1);
  });

  it('si hay más registros que los de la página, avisa que se puede acotar escribiendo', () => {
    const { fixture } = montar({
      clientes: of({ data: [cliente('c1', 'Gómez')], paginacion: { pagina: 1, porPagina: 20, total: 300, totalPaginas: 15 } }),
    });

    expect(html(fixture).textContent).toContain('Se muestran los primeros 20: escribí para acotar la búsqueda.');
  });

  it('un vendedor no pide la lista de vendedores (el back se la niega) y no ve ese campo', () => {
    const { fixture, servicios } = montar({ rol: 'vendedor' });

    expect(servicios.listarVendedores).not.toHaveBeenCalled();
    expect(html(fixture).querySelector('#vendedorId')).toBeNull();
    expect(html(fixture).querySelector('#buscar-vendedor')).toBeNull();
  });

  it('el admin carga los vendedores y puede elegir uno', () => {
    const { fixture, servicios } = montar({ vendedores: of({ data: [{ _id: 'v1', nombre: 'Ana', apellido: 'Gómez' }] }) });

    expect(servicios.listarVendedores).toHaveBeenCalledTimes(1);
    expect(opcionesDe(fixture, '#vendedorId')).toEqual(['', 'v1']);
  });

  it('si falla la carga lo indica junto al buscador y Reintentar vuelve a pedir', () => {
    const clientes$ = new Subject<unknown>();
    const { fixture, servicios } = montar({ clientes: clientes$ });
    clientes$.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    expect(fixture.componentInstance.clientesBusq.error).toBeTrue();
    expect(html(fixture).textContent).toContain('No se pudieron cargar los clientes.');

    servicios.listarClientes.and.returnValue(of({ data: [cliente('c1', 'Gómez')] }));
    (Array.from(html(fixture).querySelectorAll('button')).find((b) => b.textContent?.includes('Reintentar')) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(servicios.listarClientes).toHaveBeenCalledTimes(2);
    expect(opcionesDe(fixture, '#clienteId')).toEqual(['', 'c1']);
    expect(html(fixture).textContent).not.toContain('No se pudieron cargar los clientes.');
  });

  it('si se destruye antes de que respondan las listas, no se cargan los datos (suscripción cancelada)', () => {
    const clientes$ = new Subject<unknown>();
    const { fixture } = montar({ clientes: clientes$ });

    fixture.destroy();
    clientes$.next({ data: [cliente('c1', 'Gómez')] });

    expect(fixture.componentInstance.clientesBusq.opciones).toEqual([]);
  });
});

describe('VentaFormComponent: búsqueda remota', () => {
  function escribir(fixture: ComponentFixture<VentaFormComponent>, id: string, texto: string): void {
    const input = html(fixture).querySelector(`#${id}`) as HTMLInputElement;
    input.value = texto;
    input.dispatchEvent(new Event('input'));
  }

  it('al escribir en el buscador de clientes pide al backend ese texto, una vez que se deja de tipear', fakeAsync(() => {
    const { fixture, servicios } = montar();
    servicios.listarClientes.calls.reset();
    servicios.listarClientes.and.returnValue(of({ data: [cliente('c2', 'Pérez')] }));

    escribir(fixture, 'buscar-cliente', 'pé');
    escribir(fixture, 'buscar-cliente', 'pére');
    tick(299);
    expect(servicios.listarClientes).not.toHaveBeenCalled();
    tick(1);
    fixture.detectChanges();

    expect(servicios.listarClientes).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 20, busqueda: 'pére' });
    expect(opcionesDe(fixture, '#clienteId')).toEqual(['', 'c2']);
  }));

  it('cada lista se busca por separado', fakeAsync(() => {
    const { fixture, servicios } = montar();
    servicios.listarProductos.calls.reset();
    servicios.listarServicios.calls.reset();
    servicios.listarClientes.calls.reset();

    escribir(fixture, 'buscar-producto', 'arado');
    escribir(fixture, 'buscar-servicio', 'service');
    tick(300);

    expect(servicios.listarProductos).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 20, busqueda: 'arado' });
    expect(servicios.listarServicios).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 20, busqueda: 'service' });
    expect(servicios.listarClientes).not.toHaveBeenCalled();
  }));

  it('el cliente elegido sigue en el desplegable aunque la búsqueda nueva no lo incluya', fakeAsync(() => {
    const { fixture, servicios } = montar({ clientes: of({ data: [cliente('c1', 'Gómez'), cliente('c2', 'Pérez')] }) });
    fixture.componentInstance.form.patchValue({ clienteId: 'c1' });
    servicios.listarClientes.and.returnValue(of({ data: [cliente('c3', 'Suárez')] }));

    escribir(fixture, 'buscar-cliente', 'suarez');
    tick(300);
    fixture.detectChanges();

    expect(opcionesDe(fixture, '#clienteId')).toEqual(['', 'c1', 'c3']);
    expect(fixture.componentInstance.form.value.clienteId).toBe('c1');
  }));

  it('el subtotal usa el precio del producto elegido aunque ya no esté entre los resultados', fakeAsync(() => {
    const { fixture, servicios } = montar({ productos: of({ data: [producto('p1', 'Arado', 2500)] }) });
    const componente = fixture.componentInstance;
    componente.items.at(0).patchValue({ productoId: 'p1', cantidad: 3 });
    servicios.listarProductos.and.returnValue(of({ data: [producto('p2', 'Tractor', 90000)] }));

    escribir(fixture, 'buscar-producto', 'tractor');
    tick(300);

    expect(componente.productosBusq.opciones.map((p) => p._id)).toEqual(['p1', 'p2']);
    expect(componente.subtotal(0)).toBe(7500);
    expect(componente.total).toBe(7500);
  }));

  it('avisa si la cantidad supera el stock de un producto elegido en una búsqueda anterior', () => {
    const { fixture } = montar({ productos: of({ data: [producto('p1', 'Arado', 2500, 2)] }) });
    fixture.componentInstance.items.at(0).patchValue({ productoId: 'p1', cantidad: 5 });

    expect(fixture.componentInstance.sinStock(0)).toBeTrue();
  });

  it('un servicio tildado se mantiene visible aunque la búsqueda siguiente no lo traiga', fakeAsync(() => {
    const { fixture, servicios } = montar({
      servicios: of({ data: [{ _id: 's1', descripcion: 'Service', importe_por_hora: 500 }] }),
    });
    fixture.componentInstance.alternarServicio('s1', true);
    servicios.listarServicios.and.returnValue(of({ data: [{ _id: 's2', descripcion: 'Reparación', importe_por_hora: 700 }] }));

    escribir(fixture, 'buscar-servicio', 'repar');
    tick(300);
    fixture.detectChanges();

    const tildes = Array.from(html(fixture).querySelectorAll('input[type="checkbox"]')) as HTMLInputElement[];
    expect(tildes.map((t) => t.id)).toEqual(['servicio-s1', 'servicio-s2']);
    expect(tildes.map((t) => t.checked)).toEqual([true, false]);
  }));

  it('si ningún servicio coincide con la búsqueda lo dice', fakeAsync(() => {
    const { fixture, servicios } = montar();
    servicios.listarServicios.and.returnValue(of({ data: [] }));

    escribir(fixture, 'buscar-servicio', 'xyz');
    tick(300);
    fixture.detectChanges();

    expect(html(fixture).textContent).toContain('Ningún servicio coincide con la búsqueda.');
  }));
});

describe('VentaFormComponent: edición', () => {
  const ventaGuardada = {
    _id: 'v1',
    estado: 'pendiente',
    cliente: cliente('c9', 'Rossi'),
    vendedor: { _id: 've9', nombre: 'Luis', apellido: 'Paz' },
    fechaEntrega: null,
    items: [{ producto: producto('p9', 'Sembradora', 4000), cantidad: 2, precioUnitario: 4000 }],
    servicios: [{ _id: 's9', descripcion: 'Calibración', importe_por_hora: 800 }],
  };

  it('muestra el cliente, vendedor, producto y servicio de la venta aunque no estén en la primera página de resultados', () => {
    const { fixture } = montar({ idVenta: 'v1', venta: ventaGuardada });

    expect(opcionesDe(fixture, '#clienteId')).toContain('c9');
    expect(opcionesDe(fixture, '#vendedorId')).toContain('ve9');
    expect(opcionesDe(fixture, '#producto-0')).toContain('p9');
    expect((html(fixture).querySelector('#clienteId') as HTMLSelectElement).value).toBe('c9');
    expect((html(fixture).querySelector('#servicio-s9') as HTMLInputElement).checked).toBeTrue();
    expect(fixture.componentInstance.subtotal(0)).toBe(8000);
  });

  it('no pierde lo elegido cuando después llega la primera página de resultados', () => {
    const clientes$ = new Subject<unknown>();
    const { fixture } = montar({ idVenta: 'v1', venta: ventaGuardada, clientes: clientes$ });

    clientes$.next({ data: [cliente('c1', 'Gómez')] });
    fixture.detectChanges();

    expect(opcionesDe(fixture, '#clienteId')).toEqual(['', 'c9', 'c1']);
    expect(fixture.componentInstance.form.value.clienteId).toBe('c9');
  });
});
