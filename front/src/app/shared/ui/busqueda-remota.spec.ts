import { DestroyRef, EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ConsultaListado, Listado } from '../models/listado.model';
import { BusquedaRemota } from './busqueda-remota';

interface Item { _id: string; nombre: string }
const item = (_id: string, nombre = _id): Item => ({ _id, nombre });

describe('BusquedaRemota', () => {
  let destroyRef: DestroyRef;
  let injector: EnvironmentInjector;
  let pedir: jasmine.Spy<(c: ConsultaListado) => Observable<Listado<Item>>>;
  let elegidos: string[];

  function crear(porPagina?: number): BusquedaRemota<Item> {
    return new BusquedaRemota<Item>(pedir, destroyRef, () => elegidos, porPagina);
  }

  beforeEach(() => {
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    destroyRef = injector.get(DestroyRef);
    pedir = jasmine.createSpy('pedir').and.returnValue(of({ data: [item('a'), item('b')] }));
    elegidos = [];
  });

  afterEach(() => {
    if (!injector.destroyed) injector.destroy();
  });

  it('al cargar pide solo la primera página, sin texto', () => {
    const busqueda = crear();

    busqueda.cargar();

    expect(pedir).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 20, busqueda: undefined });
    expect(busqueda.opciones.map((o) => o._id)).toEqual(['a', 'b']);
    expect(busqueda.cargando).toBeFalse();
  });

  it('espera a que se deje de escribir y pide solo el último texto', fakeAsync(() => {
    const busqueda = crear();

    busqueda.buscar('p');
    tick(100);
    busqueda.buscar('pe');
    tick(100);
    busqueda.buscar(' per ');
    tick(299);
    expect(pedir).not.toHaveBeenCalled();

    tick(1);
    expect(pedir).toHaveBeenCalledOnceWith({ pagina: 1, porPagina: 20, busqueda: 'per' });
  }));

  it('no repite el pedido si el texto no cambió', fakeAsync(() => {
    const busqueda = crear();

    busqueda.buscar('perez');
    tick(300);
    busqueda.buscar('perez ');
    tick(300);

    expect(pedir).toHaveBeenCalledTimes(1);
  }));

  it('al borrar la búsqueda vuelve a pedir la primera página completa', fakeAsync(() => {
    const busqueda = crear();

    busqueda.buscar('perez');
    tick(300);
    busqueda.buscar('');
    tick(300);

    expect(pedir.calls.mostRecent().args[0]).toEqual({ pagina: 1, porPagina: 20, busqueda: undefined });
  }));

  it('mantiene entre las opciones lo que ya está elegido aunque la búsqueda no lo incluya', () => {
    const busqueda = crear();
    busqueda.recordar([item('x', 'Elegido')]);
    elegidos = ['x'];

    busqueda.cargar();

    expect(busqueda.opciones.map((o) => o._id)).toEqual(['x', 'a', 'b']);
  });

  it('no duplica un elegido que sí está entre los resultados', () => {
    const busqueda = crear();
    elegidos = ['a', 'a', null as unknown as string];

    busqueda.cargar();

    expect(busqueda.opciones.map((o) => o._id)).toEqual(['a', 'b']);
  });

  it('recordar suma a las opciones lo que ya se tenía (ej. al editar una venta)', () => {
    const busqueda = crear();
    busqueda.cargar();
    elegidos = ['x'];

    busqueda.recordar([item('x'), null, undefined]);

    expect(busqueda.opciones.map((o) => o._id)).toEqual(['x', 'a', 'b']);
  });

  it('conocido devuelve lo que se vio en cualquier búsqueda anterior', fakeAsync(() => {
    const busqueda = crear();
    busqueda.cargar();
    pedir.and.returnValue(of({ data: [item('z')] }));

    busqueda.buscar('z');
    tick(300);

    expect(busqueda.opciones.map((o) => o._id)).toEqual(['z']);
    expect(busqueda.conocido('a')?._id).toBe('a');
    expect(busqueda.conocido('inexistente')).toBeUndefined();
    expect(busqueda.conocido(null)).toBeUndefined();
  }));

  it('avisa que hay más resultados que los mostrados', () => {
    pedir.and.returnValue(of({ data: [item('a')], paginacion: { pagina: 1, porPagina: 1, total: 57, totalPaginas: 57 } }));
    const busqueda = crear(1);

    busqueda.cargar();

    expect(busqueda.hayMas).toBeTrue();
    expect(pedir).toHaveBeenCalledWith({ pagina: 1, porPagina: 1, busqueda: undefined });
  });

  it('no avisa nada si entran todos los resultados', () => {
    pedir.and.returnValue(of({ data: [item('a')], paginacion: { pagina: 1, porPagina: 20, total: 1, totalPaginas: 1 } }));
    const busqueda = crear();

    busqueda.cargar();

    expect(busqueda.hayMas).toBeFalse();
  });

  it('si falla marca el error, conserva las opciones anteriores y permite reintentar', () => {
    const busqueda = crear();
    busqueda.cargar();
    pedir.and.returnValue(throwError(() => new Error('sin conexión')));

    busqueda.cargar('perez');

    expect(busqueda.error).toBeTrue();
    expect(busqueda.cargando).toBeFalse();
    expect(busqueda.opciones.map((o) => o._id)).toEqual(['a', 'b']);

    pedir.and.returnValue(of({ data: [item('c')] }));
    busqueda.cargar();

    expect(busqueda.error).toBeFalse();
    expect(busqueda.busqueda).toBe('perez');
    expect(busqueda.opciones.map((o) => o._id)).toEqual(['c']);
  });

  it('después de un error siguen funcionando las búsquedas siguientes', fakeAsync(() => {
    const busqueda = crear();
    pedir.and.returnValue(throwError(() => new Error('falló')));
    busqueda.buscar('uno');
    tick(300);
    expect(busqueda.error).toBeTrue();

    pedir.and.returnValue(of({ data: [item('c')] }));
    busqueda.buscar('dos');
    tick(300);

    expect(busqueda.error).toBeFalse();
    expect(busqueda.opciones.map((o) => o._id)).toEqual(['c']);
  }));

  it('una respuesta vieja no pisa a la nueva', () => {
    const lenta = new Subject<Listado<Item>>();
    const rapida = new Subject<Listado<Item>>();
    pedir.and.returnValues(lenta, rapida);
    const busqueda = crear();

    busqueda.cargar('uno');
    busqueda.cargar('dos');
    rapida.next({ data: [item('nueva')] });
    lenta.next({ data: [item('vieja')] });

    expect(busqueda.opciones.map((o) => o._id)).toEqual(['nueva']);
    expect(busqueda.busqueda).toBe('dos');
  });

  it('mientras espera la respuesta está cargando', () => {
    const respuesta = new Subject<Listado<Item>>();
    pedir.and.returnValue(respuesta);
    const busqueda = crear();

    busqueda.cargar();
    expect(busqueda.cargando).toBeTrue();

    respuesta.next({ data: [] });
    expect(busqueda.cargando).toBeFalse();
  });

  it('si se destruye la pantalla, una respuesta tardía no cambia nada', () => {
    const respuesta = new Subject<Listado<Item>>();
    pedir.and.returnValue(respuesta);
    const busqueda = crear();
    busqueda.cargar();

    injector.destroy();
    respuesta.next({ data: [item('tarde')] });

    expect(busqueda.opciones).toEqual([]);
  });
});
