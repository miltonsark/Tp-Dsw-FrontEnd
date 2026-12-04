import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterLink, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ClienteDashboardComponent } from './cliente-dashboard.component';
import { VentasService } from '../../ventas/ventas.service';
import { AuthService } from '../../../shared/services/auth.service';
import { CarritoService } from '../../../shared/services/carrito.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { StatusChipComponent } from '../../../shared/ui/status-chip.component';
import { Venta } from '../../../shared/models/venta.model';
import { Listado } from '../../../shared/models/listado.model';

registerLocaleData(localeEsAr);

describe('ClienteDashboardComponent', () => {
  let fixture: ComponentFixture<ClienteDashboardComponent>;
  let listar: jasmine.Spy;

  const venta = (_id: string, importe: number): Venta =>
    Object.assign(new Venta(), {
      _id,
      estado: 'pendiente',
      fechaContacto: new Date(2026, 10, 20),
      items: [{ producto: null, cantidad: 2, precioUnitario: importe }],
    });

  function montar(respuesta: unknown = of({ data: [] })): void {
    // El stub no tiene getVentas: si el panel intentara bajar todo el historial, el test fallaría
    listar = jasmine.createSpy('listar').and.returnValue(respuesta);
    TestBed.configureTestingModule({
      declarations: [ClienteDashboardComponent],
      imports: [PageHeaderComponent, StatusChipComponent, RouterLink],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-AR' },
        { provide: VentasService, useValue: { listar } },
        { provide: AuthService, useValue: { getDecodedTokenPayload: () => ({ usuario: 'ana' }) } },
        { provide: CarritoService, useValue: { unidades: () => 0 } },
      ],
    });
    fixture = TestBed.createComponent(ClienteDashboardComponent);
    fixture.detectChanges();
  }

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('pide solo los últimos 3 pedidos y no todo el historial', () => {
    montar();

    expect(listar).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 3 });
  });

  it('muestra los pedidos que devolvió el backend, en ese orden', () => {
    montar(of({ data: [venta('v3', 300), venta('v2', 200), venta('v1', 100)] } as Listado<Venta>));

    expect(fixture.componentInstance.recientes.map((v) => v._id)).toEqual(['v3', 'v2', 'v1']);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(3);
    expect(fixture.componentInstance.cargando).toBeFalse();
  });

  it('con un historial largo no muestra más de lo que devolvió la página pedida', () => {
    montar(of({ data: [venta('v3', 300), venta('v2', 200), venta('v1', 100)], paginacion: { pagina: 1, porPagina: 3, total: 250, totalPaginas: 84 } }));

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(3);
  });

  it('sin pedidos invita a ir al catálogo', () => {
    montar(of({ data: [] }));

    expect(texto()).toContain('Todavía no hiciste pedidos.');
  });

  it('mientras carga lo indica', () => {
    montar(new Subject());

    expect(fixture.componentInstance.cargando).toBeTrue();
    expect(texto()).toContain('Cargando tus pedidos…');
  });

  it('si falla muestra el error y Reintentar vuelve a pedir', () => {
    montar(throwError(() => new Error('sin conexión')));

    expect(fixture.componentInstance.error).toBe('No se pudieron cargar tus pedidos.');
    expect(texto()).toContain('No se pudieron cargar tus pedidos.');

    listar.and.returnValue(of({ data: [venta('v1', 100)] }));
    fixture.componentInstance.cargar();
    fixture.detectChanges();

    expect(listar).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.error).toBe('');
    expect(fixture.componentInstance.recientes.length).toBe(1);
  });

  it('si se destruye antes de que responda el backend, no se carga nada', () => {
    const respuesta = new Subject<Listado<Venta>>();
    montar(respuesta);

    fixture.destroy();
    respuesta.next({ data: [venta('v1', 100)] });

    expect(fixture.componentInstance.recientes).toEqual([]);
  });
});
