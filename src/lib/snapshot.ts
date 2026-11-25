import type { Rates } from './types';

/**
 * Último valor conocido de cada cotización, para cuando no se puede consultar en internet
 * (por ejemplo dentro de la página de Claude). Se reemplaza solo por una cotización más nueva.
 *
 * Dólar blue: venta $1.675 / compra $1.655, última actualización publicada el lunes 23/11/2026 (DolarApi y Bluelytics).
 * UVA: valor del 24/11/2026 según el BCRA vía ArgentinaDatos.
 */
export const SNAPSHOT: Required<Rates> = {
  USD: { value: 1675, buy: 1655, date: '2026-11-23T21:03:00.000Z', source: 'snapshot' },
  UVA: { value: 2206.78, date: '2026-11-24', source: 'snapshot' },
};
