const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

const moneyCents = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compact = new Intl.NumberFormat('es-AR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Evita "-$ 0": un cero negativo o un valor que se redondea a cero se muestra como cero. */
const clean = (n: number, decimals = 0) => {
  const f = 10 ** decimals;
  const r = Math.round((isFinite(n) ? n : 0) * f) / f;
  return r === 0 ? 0 : r;
};

export function fmt(n: number): string {
  return money.format(clean(n));
}

export function fmtCents(n: number): string {
  return moneyCents.format(clean(n, 2));
}

/** "$1,2 M" para ejes de gráficos. */
export function fmtCompact(n: number): string {
  return '$' + compact.format(n);
}

/** Convierte lo que tipea el usuario ("1.234,50" o "1234.5") a número. */
export function parseAmount(v: string | number | null | undefined): number {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (!v) return 0;
  let s = String(v).trim().replace(/[^\d.,-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

const usd = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const uva = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Monto en su moneda: "$ 1.000", "US$ 120,50", "1.234,56 UVA". */
export function fmtCur(n: number, currency?: string): string {
  if (currency === 'USD') return 'US$ ' + usd.format(clean(n, 2));
  if (currency === 'UVA') return uva.format(clean(n, 2)) + ' UVA';
  return fmt(n);
}

/** Cotización en pesos con centavos: "$ 1.675" o "$ 1.523,45". */
export function fmtRate(n: number): string {
  return '$ ' + uva.format(clean(n, 2)).replace(/,00$/, '');
}
