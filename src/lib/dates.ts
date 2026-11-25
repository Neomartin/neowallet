import type { YM } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentYM(): YM {
  return todayISO().slice(0, 7);
}

export function ymOf(date: string): YM {
  return date.slice(0, 7);
}

export function addMonths(ym: YM, n: number): YM {
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Meses de diferencia b - a. */
export function diffMonths(a: YM, b: YM): number {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

export function monthRange(from: YM, count: number): YM[] {
  return Array.from({ length: count }, (_, i) => addMonths(from, i));
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function monthName(ym: YM): string {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function monthOnly(ym: YM): string {
  return MONTHS[Number(ym.split('-')[1]) - 1];
}

/** "ene 27" */
export function monthShort(ym: YM, withYear = true): string {
  const [y, m] = ym.split('-').map(Number);
  return withYear ? `${SHORT[m - 1]} ${String(y).slice(2)}` : SHORT[m - 1];
}

export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
}
