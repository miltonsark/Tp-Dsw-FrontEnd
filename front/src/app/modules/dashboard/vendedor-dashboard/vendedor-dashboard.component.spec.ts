import { LOCALE_ID } from '@angular/core';
import { formatDate, registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterLink, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { VendedorDashboardComponent } from './vendedor-dashboard.component';
import { VentasService } from '../../ventas/ventas.service';
import { ProductosService } from '../../productos/producto.service';
import { ServiciosService } from '../../servicios/servicio.service';
import { SolicitudesService } from '../../solicitudes/solicitud.service';
import { AuthService } from '../../../shared/services/auth.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { TablaVentasComponent } from '../../../shared/ui/tabla-ventas.component';
import { ResumenVentas, Venta } from '../../../shared/models/venta.model';

registerLocaleData(localeEsAr);

describe('VendedorDashboardComponent', () => {
  let fixture: ComponentFixture<VendedorDashboardComponent>;
  let resumen: jasmine.Spy;
  let listar: jasmine.Spy;
  let getProductos: jasmine.Spy;
  let getServicios: jasmine.Spy;
  let getSolicitudes: jasmine.Spy;

  const datosResumen: ResumenVentas = { pendientes: 37, ventas: 12, vendido: 450000, desde: '', hasta: '' };
  const pendiente = (_id: string): Venta =>
    Object.assign(new Venta(), { _id, estado: 'pendiente', fechaContacto: new Date(2026, 10, 20), items: [] });

  function montar(rol: 'admin' | 'vendedor' | 'operario', respuestas: { resumen?: unknown; listar?: unknown } = {}): void {
    // Los stubs no tienen getVentas: si el panel intentara bajar todas las ventas, el test fallaría
    resumen = jasmine.createSpy('resumen').and.returnValue(respuestas.resumen ?? of({ data: datosResumen }));
    listar = jasmine.createSpy('listar').and.returnValue(respuestas.listar ?? of({ data: [] }));
    getProductos = jasmine.createSpy('getProductos').and.returnValue(of({ data: [] }));
    getServicios = jasmine.createSpy('getServicios').and.returnValue(of({ data: [] }));
    getSolicitudes = jasmine.createSpy('getSolicitudes').and.returnValue(of({ data: [] }));
    TestBed.configureTestingModule({
      declarations: [VendedorDashboardComponent],
      imports: [PageHeaderComponent, TablaVentasComponent, RouterLink],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-AR' },
        { provide: VentasService, useValue: { resumen, listar } },
        { provide: ProductosService, useValue: { getProductos } },
        { provide: ServiciosService, useValue: { getServicios } },
        { provide: SolicitudesService, useValue: { getSolicitudes } },
        {
          provide: AuthService,
          useValue: {
            getRol: () => rol,
            getDecodedTokenPayload: () => ({ usuario: 'ana' }),
            getVendedorId: () => 'v1',
            getOperarioId: () => 'o1',
          },
        },
      ],
    });
    fixture = TestBed.createComponent(VendedorDashboardComponent);
    fixture.detectChanges();
  }

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const filas = () => (fixture.nativeElement as HTMLElement).querySelectorAll('app-tabla-ventas tbody tr').length;

  it('pide los indicadores del mes al backend (de este mes, hasta hoy) en vez de bajar las ventas', () => {
    montar('admin');
    const hoy = new Date();

    expect(resumen).toHaveBeenCalledOnceWith({
      desde: formatDate(new Date(hoy.getFullYear(), hoy.getMonth(), 1), 'yyyy-MM-dd', 'es-AR'),
      hasta: formatDate(hoy, 'yyyy-MM-dd', 'es-AR'),
    });
  });

  it('de los pendientes pide solo una página corta, filtrada por estado', () => {
    montar('admin');

    expect(listar).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 5 }, { estado: 'pendiente' });
  });

  it('los indicadores salen del resumen: los pendientes son el total, no los que entran en la tabla', () => {
    montar('admin', { listar: of({ data: [pendiente('a'), pendiente('b')] }) });

    expect(fixture.componentInstance.resumen).toEqual(datosResumen);
    expect(filas()).toBe(2);
    expect(texto()).toContain('37');
    expect(texto()).toContain('12');
    expect(texto()).toMatch(/\$\s?450\.000/);
  });

  it('el vendedor ve los mismos indicadores (el backend ya los limita a sus ventas)', () => {
    montar('vendedor');

    expect(resumen).toHaveBeenCalledTimes(1);
    expect(texto()).toContain('Tus ventas del mes');
    expect(fixture.componentInstance.resumen?.ventas).toBe(12);
  });

  it('solo el admin consulta el stock', () => {
    montar('vendedor');

    expect(getProductos).not.toHaveBeenCalled();
  });

  it('el operario no pide ventas: ve sus servicios y las solicitudes', () => {
    montar('operario');

    expect(resumen).not.toHaveBeenCalled();
    expect(listar).not.toHaveBeenCalled();
    expect(getServicios).toHaveBeenCalledOnceWith({ operarioId: 'o1' });
    expect(getSolicitudes).toHaveBeenCalledOnceWith({ estado: 'pendiente' });
  });

  it('mientras carga muestra puntos suspensivos en los indicadores', () => {
    montar('admin', { resumen: new Subject() });

    expect(fixture.componentInstance.cargando).toBeTrue();
    expect(texto()).toContain('…');
  });

  it('si falla alguno de los dos pedidos muestra el error y Reintentar vuelve a pedir ambos', () => {
    montar('admin', { resumen: throwError(() => new Error('caído')) });

    expect(fixture.componentInstance.error).toBe('No se pudieron cargar las ventas.');
    expect(texto()).toContain('No se pudieron cargar las ventas.');

    resumen.and.returnValue(of({ data: datosResumen }));
    fixture.componentInstance.cargar();

    expect(resumen).toHaveBeenCalledTimes(2);
    expect(listar).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.error).toBe('');
    expect(fixture.componentInstance.resumen).toEqual(datosResumen);
  });

  it('si se destruye antes de que responda el backend, no se carga nada', () => {
    const respuesta = new Subject<{ data: ResumenVentas }>();
    montar('admin', { resumen: respuesta });

    fixture.destroy();
    respuesta.next({ data: datosResumen });

    expect(fixture.componentInstance.resumen).toBeNull();
  });
});
