import type { Rates } from './types';

/**
 * Último valor conocido de cada cotización, para cuando no se puede consultar en internet
 * (por ejemplo dentro de la página de Claude). Se reemplaza solo por una cotización más nueva.
 *
 * Dólar blue: venta $1.700 / compra $1.680 el 24/11/2026 (Bluelytics); el día anterior estaba en $1.675.
 * UVA: valor del 25/11/2026 según el BCRA vía ArgentinaDatos.
 */
export const SNAPSHOT: Required<Rates> = {
  USD: { value: 1700, buy: 1680, prev: 1675, date: '2026-11-24', source: 'snapshot' },
  UVA: { value: 2213.19, prev: 2206.78, date: '2026-11-25', source: 'snapshot' },
};
