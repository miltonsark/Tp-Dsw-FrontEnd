import { Notificacion, Venta } from '../models/venta.model';

/** Total de los productos de una venta (cantidad × precio de cada renglón). */
export function totalVenta(venta: Venta): number {
  return (venta.items ?? []).reduce((total, item) => total + item.cantidad * item.precioUnitario, 0);
}

/** Ventas de la más nueva a la más vieja. */
export function ordenarPorFecha(ventas: Venta[]): Venta[] {
  return [...ventas].sort((a, b) => new Date(b.fechaContacto).getTime() - new Date(a.fechaContacto).getTime());
}

/**
 * Texto para avisarle a quien hizo la operación qué pasó con el mail al cliente.
 * null cuando no hay nada que decir (no se pidió avisar, o el envío de mails está desactivado).
 */
export function avisoDeMail(notificacion?: Notificacion | null): { tipo: 'exito' | 'info'; texto: string } | null {
  switch (notificacion?.estado) {
    case 'enviado':
      return { tipo: 'exito', texto: `Le avisamos al cliente por mail (${notificacion.para}).` };
    case 'fallido':
      return { tipo: 'info', texto: 'No se pudo enviar el mail al cliente. Avisale por otro medio.' };
    case 'sin_mail':
      return { tipo: 'info', texto: 'El cliente no tiene mail cargado: avisale por otro medio.' };
    default:
      return null;
  }
}
