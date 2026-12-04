import { Venta } from '../models/venta.model';
import { ordenarPorFecha, totalVenta } from './venta';

describe('utilidades de venta', () => {
  function venta(datos: Partial<Venta>): Venta {
    return Object.assign(new Venta(), { _id: Math.random().toString(36).slice(2), items: [], ...datos });
  }

  it('usa cantidad × precio de cada renglón para el total', () => {
    const v = venta({ items: [
      { producto: null, cantidad: 2, precioUnitario: 100 },
      { producto: null, cantidad: 3, precioUnitario: 50 },
    ] });

    expect(totalVenta(v)).toBe(350);
  });

  it('el total de una venta sin renglones es 0', () => {
    expect(totalVenta(venta({ items: undefined }))).toBe(0);
  });

  it('ordena las ventas de la más nueva a la más vieja sin modificar la lista original', () => {
    const vieja = venta({ _id: 'vieja', fechaContacto: new Date(2026, 9, 1) });
    const nueva = venta({ _id: 'nueva', fechaContacto: new Date(2026, 10, 10) });
    const original = [vieja, nueva];

    expect(ordenarPorFecha(original).map((v) => v._id)).toEqual(['nueva', 'vieja']);
    expect(original.map((v) => v._id)).toEqual(['vieja', 'nueva']);
  });
});
