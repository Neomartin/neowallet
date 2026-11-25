import { todayISO } from './dates';
import type { Currency, Rate, Rates } from './types';
import { fmtRate } from './format';

/** Fuentes públicas, gratuitas y sin clave. */
export const SOURCES = {
  USD: {
    url: 'https://dolarapi.com/v1/dolares/blue',
    evo: 'https://api.bluelytics.com.ar/v2/evolution.json?days=15',
    name: 'Bluelytics (dólar blue)',
    check: 'https://dolarhoy.com/cotizaciondolarblue',
    checkName: 'DolarHoy',
  },
  UVA: {
    url: 'https://api.argentinadatos.com/v1/finanzas/indices/uva',
    name: 'ArgentinaDatos (UVA del BCRA)',
    check: 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp',
    checkName: 'BCRA',
  },
} as const;

async function getJSON(url: string, ms = 10000): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

/** Bluelytics: historial diario; da el valor más reciente y el del día anterior (para la flecha). */
async function fetchBlueEvolution(): Promise<Rate> {
  const list = (await getJSON(SOURCES.USD.evo)) as { source?: string; date?: string; value_sell?: number; value_buy?: number }[];
  const blue = (Array.isArray(list) ? list : [])
    .filter((x) => x && x.source === 'Blue' && x.date && Number(x.value_sell) > 0)
    .sort((a, b) => (b.date! > a.date! ? 1 : -1));
  if (!blue.length) throw new Error('Respuesta inesperada');
  const last = blue[0];
  const before = blue.find((x) => Number(x.value_sell) !== Number(last.value_sell) && x.date! < last.date!);
  return {
    value: Number(last.value_sell),
    buy: Number(last.value_buy) || undefined,
    prev: before ? Number(before.value_sell) : undefined,
    date: last.date!,
    source: 'auto',
    fetchedAt: new Date().toISOString(),
  };
}

/** Dólar blue: Bluelytics (con variación) y, si falla, DolarApi { compra, venta, fechaActualizacion }. Usamos el de venta. */
export async function fetchBlue(): Promise<Rate> {
  try {
    return await fetchBlueEvolution();
  } catch {
    const d = (await getJSON(SOURCES.USD.url)) as { compra?: number; venta?: number; fechaActualizacion?: string };
    const venta = Number(d?.venta);
    if (!isFinite(venta) || venta <= 0) throw new Error('Respuesta inesperada');
    return {
      value: venta,
      buy: Number(d.compra) || undefined,
      date: d.fechaActualizacion || new Date().toISOString(),
      source: 'auto',
      fetchedAt: new Date().toISOString(),
    };
  }
}

/** UVA: lista diaria [{ fecha, valor }]. Tomamos la de hoy o la última disponible. */
export async function fetchUva(): Promise<Rate> {
  const list = (await getJSON(SOURCES.UVA.url, 15000)) as { fecha: string; valor: number }[];
  if (!Array.isArray(list) || !list.length) throw new Error('Respuesta inesperada');
  const today = todayISO(); // fecha local: de noche, en UTC ya sería "mañana"
  const valid = list.filter((x) => x && typeof x.valor === 'number' && x.fecha <= today);
  const last = (valid.length ? valid : list).reduce((a, b) => (b.fecha > a.fecha ? b : a));
  const prev = (valid.length ? valid : list)
    .filter((x) => x.fecha < last.fecha && x.valor !== last.valor)
    .reduce<{ fecha: string; valor: number } | undefined>((a, b) => (!a || b.fecha > a.fecha ? b : a), undefined);
  return { value: last.valor, prev: prev?.valor, date: last.fecha, source: 'auto', fetchedAt: new Date().toISOString() };
}

/** Pesos por unidad: la cotización fijada del movimiento o, si no hay, la del día. */
export function unitRate(currency: Currency | undefined, fx: number | undefined, rates: Rates): number {
  if (!currency || currency === 'ARS') return 1;
  if (fx && fx > 0) return fx;
  return rates[currency]?.value ?? 0;
}

export function toARS(amount: number, currency: Currency | undefined, fx: number | undefined, rates: Rates): number {
  return amount * unitRate(currency, fx, rates);
}

/** ¿Hay montos en esta moneda que dependen de la cotización del día y no la tenemos? */
export function missingRate(currency: Currency | undefined, fx: number | undefined, rates: Rates): boolean {
  return !!currency && currency !== 'ARS' && !(fx && fx > 0) && !rates[currency]?.value;
}

/** ¿Conviene volver a pedir la cotización? Dólar: cada 3 h. UVA (cambia una vez por día): cada 12 h. */
export function isStale(r: Rate | undefined, currency: 'USD' | 'UVA'): boolean {
  if (!r) return true;
  const t = Date.parse(r.fetchedAt ?? r.date);
  const hours = currency === 'USD' ? 3 : 12;
  return !isFinite(t) || Date.now() - t > hours * 3600 * 1000;
}

/** Subió = flecha hacia arriba; bajó = hacia abajo. null si no hay valor anterior para comparar (o fue cargada a mano). */
export function rateTrend(r: Pick<Rate, 'value' | 'prev' | 'source'> | undefined) {
  if (!r || r.source === 'manual' || !r.prev || r.prev === r.value) return null;
  const d = r.value - r.prev;
  return { up: d > 0, diff: (d > 0 ? '+' : '−') + fmtRate(Math.abs(d)).replace('$ ', '') };
}

/** De cuándo es la cotización, en pocas palabras ("24 nov", "hoy 14:05", "cargada a mano"). */
export function rateWhen(r: Rate | undefined): string {
  if (!r) return 'sin cotización';
  if (r.source === 'manual') return 'cargada a mano';
  const d = new Date(r.date.length === 10 ? r.date + 'T12:00:00' : r.date);
  if (r.source === 'snapshot') {
    return isNaN(+d) ? 'último valor conocido' : 'al ' + d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  }
  if (isNaN(+d)) return '';
  const today = new Date().toDateString() === d.toDateString();
  return today && r.date.length > 10
    ? 'hoy ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}
