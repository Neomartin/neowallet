/** Año-mes en formato "YYYY-MM". */
export type YM = string;

export type Kind = 'income' | 'expense';

/** Ingreso o gasto simple. Puede ser único o fijo (se repite todos los meses). */
export interface Movement {
  id: string;
  kind: Kind;
  description: string;
  amount: number;
  category: string;
  /** Fecha "YYYY-MM-DD". Para fijos, marca el primer mes. */
  date: string;
  recurring: boolean;
  /** Último mes (inclusive) de un fijo. Vacío = sin fin. */
  endMonth?: YM;
  note?: string;
}

export type PlanType = 'cuotas' | 'prestamo';

/** Compra en cuotas o préstamo. Las cuotas de cada mes se derivan, no se guardan. */
export interface Plan {
  id: string;
  type: PlanType;
  description: string;
  category: string;
  /** Monto financiado: total de la compra o capital del préstamo. */
  principal: number;
  installments: number;
  /** Valor de cada cuota (ya calculado o cargado a mano). */
  installmentAmount: number;
  /** Tasa nominal anual en %, solo préstamos con sistema francés. */
  rate?: number;
  /** Mes en que se paga la primera cuota. */
  firstMonth: YM;
  /** Fecha de la compra o del préstamo "YYYY-MM-DD". */
  date: string;
  note?: string;
}

export interface Categories {
  income: string[];
  expense: string[];
}

export interface WalletState {
  version: 1;
  movements: Movement[];
  plans: Plan[];
  categories: Categories;
  /** true mientras se muestran los datos de ejemplo. */
  sample: boolean;
}

/** Fila del resumen mensual. */
export interface MonthSummary {
  ym: YM;
  income: number;
  fixed: number;
  variable: number;
  cuotas: number;
  loans: number;
  expenses: number;
  balance: number;
}

/** Una cuota concreta de un plan en un mes dado. */
export interface InstallmentEntry {
  plan: Plan;
  number: number;
  amount: number;
  ym: YM;
}
