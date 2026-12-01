import { fixedInstallment, frenchInstallment } from './calc';
import { addMonths, currentYM } from './dates';
import type { Categories, CardInfo, WalletState } from './types';

export const DEFAULT_CATEGORIES: Categories = {
  income: ['Sueldo', 'Freelance', 'Ventas', 'Rendimientos', 'Otros ingresos'],
  investment: ['Plazo fijo', 'Dólares', 'Acciones y CEDEARs', 'Fondo común', 'Cripto', 'Otras inversiones'],
  expense: [
    'Supermercado',
    'Alquiler',
    'Servicios',
    'Transporte',
    'Salud',
    'Educación',
    'Salidas',
    'Ropa',
    'Hogar',
    'Tecnología',
    'Préstamos',
    'Otros gastos',
  ],
};

export const DEFAULT_CARDS: CardInfo[] = [{ name: 'Visa' }, { name: 'Mastercard' }];

export function emptyState(): WalletState {
  return {
    version: 1,
    movements: [],
    plans: [],
    categories: structuredClone(DEFAULT_CATEGORIES),
    cards: structuredClone(DEFAULT_CARDS),
    rates: {},
    sample: false,
  };
}

/** Datos de ejemplo, anclados al mes actual para que siempre se vean vigentes. */
export function sampleState(): WalletState {
  const now = currentYM();
  const d = (ym: string, day: number) => `${ym}-${String(day).padStart(2, '0')}`;
  const prev = addMonths(now, -1);
  return {
    version: 1,
    sample: true,
    categories: structuredClone(DEFAULT_CATEGORIES),
    cards: structuredClone(DEFAULT_CARDS),
    rates: {},
    movements: [
      { id: 's1', kind: 'income', description: 'Sueldo', amount: 1450000, category: 'Sueldo', date: d(addMonths(now, -6), 1), recurring: true },
      { id: 's2', kind: 'income', description: 'Proyecto web', amount: 320000, category: 'Freelance', date: d(now, 12), recurring: false },
      { id: 's3', kind: 'expense', description: 'Alquiler depto', amount: 480000, category: 'Alquiler', date: d(addMonths(now, -6), 5), recurring: true },
      { id: 's4', kind: 'expense', description: 'Internet y celular', amount: 42000, category: 'Servicios', date: d(addMonths(now, -6), 10), recurring: true },
      { id: 's5', kind: 'expense', description: 'Luz y gas', amount: 58000, category: 'Servicios', date: d(addMonths(now, -6), 15), recurring: true },
      { id: 's6', kind: 'expense', description: 'Gimnasio', amount: 35000, category: 'Salud', date: d(addMonths(now, -3), 2), recurring: true },
      { id: 's7', kind: 'expense', description: 'Supermercado', amount: 96500, category: 'Supermercado', date: d(now, 3), recurring: false, card: 'Visa' },
      { id: 's8', kind: 'expense', description: 'Verdulería', amount: 18200, category: 'Supermercado', date: d(now, 8), recurring: false },
      { id: 's9', kind: 'expense', description: 'Carga SUBE', amount: 15000, category: 'Transporte', date: d(now, 4), recurring: false },
      { id: 's10', kind: 'expense', description: 'Cena cumpleaños', amount: 54000, category: 'Salidas', date: d(now, 14), recurring: false, card: 'Mastercard' },
      { id: 's11', kind: 'expense', description: 'Supermercado', amount: 102300, category: 'Supermercado', date: d(prev, 6), recurring: false },
      { id: 's13', kind: 'expense', description: 'Spotify y Netflix', amount: 18, currency: 'USD', category: 'Salidas', date: d(addMonths(now, -4), 7), billMonth: addMonths(now, -3), recurring: true },
      { id: 's14', kind: 'expense', description: 'Pasaje de avión', amount: 240, currency: 'USD', category: 'Otros gastos', date: d(now, 9), billMonth: addMonths(now, 1), recurring: false },
      { id: 's15', kind: 'investment', description: 'Plazo fijo', amount: 150000, category: 'Plazo fijo', date: d(addMonths(now, -3), 5), recurring: true },
      { id: 's16', kind: 'investment', description: 'Compra de dólares', amount: 100, currency: 'USD', category: 'Dólares', date: d(now, 10), recurring: false },
      { id: 's12', kind: 'expense', description: 'Nafta', amount: 40000, category: 'Transporte', date: d(prev, 18), recurring: false },
    ],
    plans: [
      {
        id: 'p1', type: 'cuotas', description: 'Heladera no frost', category: 'Hogar',
        principal: 1080000, installments: 12, installmentAmount: fixedInstallment(1080000, 12),
        firstMonth: addMonths(now, -4), date: d(addMonths(now, -5), 20), card: 'Visa', paidMonths: [now, addMonths(now, 1)],
      },
      {
        id: 'p2', type: 'cuotas', description: 'Notebook', category: 'Tecnología',
        principal: 1500000, installments: 6, installmentAmount: fixedInstallment(1500000, 6),
        firstMonth: addMonths(now, -1), date: d(addMonths(now, -2), 9),
      },
      {
        id: 'p3', type: 'cuotas', description: 'Zapatillas', category: 'Ropa',
        principal: 180000, installments: 3, installmentAmount: fixedInstallment(180000, 3),
        firstMonth: now, date: d(prev, 28),
      },
      {
        id: 'p4', type: 'prestamo', description: 'Préstamo personal', category: 'Préstamos', lender: 'Naranja X', paidMonths: [now],
        principal: 2000000, installments: 18, rate: 62, installmentAmount: frenchInstallment(2000000, 62, 18),
        firstMonth: addMonths(now, -7), date: d(addMonths(now, -8), 3),
      },
      {
        id: 'p5', type: 'cuotas', description: 'Auriculares (compra en el exterior)', category: 'Tecnología', currency: 'USD',
        principal: 300, installments: 6, installmentAmount: fixedInstallment(300, 6),
        firstMonth: addMonths(now, -2), date: d(addMonths(now, -3), 15),
      },
      {
        id: 'p6', type: 'prestamo', description: 'Préstamo prendario UVA', category: 'Préstamos', currency: 'UVA', lender: 'Galicia',
        principal: 6000, installments: 36, rate: 8, installmentAmount: frenchInstallment(6000, 8, 36),
        firstMonth: addMonths(now, -10), date: d(addMonths(now, -11), 12),
      },
    ],
  };
}
