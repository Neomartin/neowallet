import type { Rates } from './types';

/**
 * Último valor conocido de cada cotización, para cuando no se puede consultar en internet
 * (por ejemplo dentro de la página de Claude). Se reemplaza solo por una cotización más nueva.
 *
 * Dólar blue: venta $1.665 / compra $1.645 el 01/12/2026 (Bluelytics); el día hábil anterior estaba en $1.680.
 * UVA: valor del 01/12/2026 según el BCRA vía ArgentinaDatos.
 */
export const SNAPSHOT: Required<Rates> = {
  USD: { value: 1665, buy: 1645, prev: 1680, date: '2026-12-01', source: 'snapshot' },
  UVA: { value: 2222.84, prev: 2218.01, date: '2026-12-01', source: 'snapshot' },
};
