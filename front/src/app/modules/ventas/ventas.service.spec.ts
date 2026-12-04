import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { VentasService } from './ventas.service';

describe('VentasService', () => {
  let service: VentasService;
  let http: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/ventas`;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(VentasService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('el resumen se pide al backend sin traer las ventas (por defecto, el mes en curso)', () => {
    service.resumen().subscribe(({ data }) => expect(data.pendientes).toBe(4));

    const req = http.expectOne(`${apiUrl}/resumen`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush({ data: { pendientes: 4, ventas: 2, vendido: 1500, desde: '2026-12-01T00:00:00.000Z', hasta: '2026-12-03T23:59:59.999Z' } });
  });

  it('el resumen manda el período cuando se indica', () => {
    service.resumen({ desde: '2026-12-01', hasta: '2026-12-03' }).subscribe();

    const req = http.expectOne((r) => r.url === `${apiUrl}/resumen`);
    expect(req.request.params.get('desde')).toBe('2026-12-01');
    expect(req.request.params.get('hasta')).toBe('2026-12-03');
    req.flush({ data: { pendientes: 0, ventas: 0, vendido: 0, desde: '', hasta: '' } });
  });

  it('una página de ventas manda la paginación y el filtro de estado', () => {
    service.listar({ pagina: 1, porPagina: 5 }, { estado: 'pendiente' }).subscribe(({ data }) => expect(data.length).toBe(1));

    const req = http.expectOne((r) => r.url === apiUrl);
    expect(req.request.params.get('pagina')).toBe('1');
    expect(req.request.params.get('porPagina')).toBe('5');
    expect(req.request.params.get('estado')).toBe('pendiente');
    expect(req.request.params.has('busqueda')).toBeFalse();
    req.flush({ data: [{ _id: 'v1' }] });
  });
});
