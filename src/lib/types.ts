/** Año-mes en formato "YYYY-MM". */
export type YM = string;

export type Kind = 'income' | 'expense' | 'investment';

/** Moneda en la que está expresado un monto. UVA solo para préstamos. */
export type Currency = 'ARS' | 'USD' | 'UVA';

/** Cotización de una unidad (1 USD o 1 UVA) en pesos. */
export interface Rate {
  value: number;
  /** Para el dólar: precio de compra (el de venta va en value). */
  buy?: number;
  /** Valor anterior (día previo distinto), para mostrar si subió o bajó. */
  prev?: number;
  /** Fecha y hora de la cotización (ISO). */
  date: string;
  /** auto = de internet, manual = cargada a mano, snapshot = último valor conocido que viene con la app. */
  source: 'auto' | 'manual' | 'snapshot';
  /** Cuándo la obtuvimos (ISO). */
  fetchedAt?: string;
}

export interface Rates {
  USD?: Rate;
  UVA?: Rate;
}

/** Ingreso o gasto simple. Puede ser único o fijo (se repite todos los meses). */
export interface Movement {
  id: string;
  kind: Kind;
  description: string;
  /** Monto en la moneda del movimiento. */
  amount: number;
  /** Moneda del monto. Sin valor = pesos. */
  currency?: Currency;
  /** Cotización fijada a mano. Sin valor = se usa la del día. */
  fx?: number;
  category: string;
  /** Fecha "YYYY-MM-DD". Para fijos, marca el primer mes. */
  date: string;
  /** Mes en que se paga (p. ej. el resumen de la tarjeta del mes siguiente). Sin valor = el mes de la fecha. */
  billMonth?: YM;
  recurring: boolean;
  /** Último mes (inclusive) de un fijo. Vacío = sin fin. */
  endMonth?: YM;
  /** Tarjeta con la que se pagó. Sin valor = efectivo, débito o transferencia. */
  card?: string;
  note?: string;
  /** Cambio local que todavía no llegó a la API. */
  unsynced?: 'create' | 'update';
}

export type PlanType = 'cuotas' | 'prestamo';

/** Compra en cuotas o préstamo. Las cuotas de cada mes se derivan, no se guardan. */
export interface Plan {
  id: string;
  type: PlanType;
  description: string;
  category: string;
  /** Monto financiado (en la moneda del plan): total de la compra o capital del préstamo. */
  principal: number;
  installments: number;
  /** Valor de cada cuota en la moneda del plan (ya calculado o cargado a mano). */
  installmentAmount: number;
  /** Moneda del plan. Sin valor = pesos. */
  currency?: Currency;
  /** Cotización fijada a mano. Sin valor = se usa la del día. */
  fx?: number;
  /** Tasa nominal anual en %, solo préstamos con sistema francés. */
  rate?: number;
  /** Mes en que se paga la primera cuota. */
  firstMonth: YM;
  /** Fecha de la compra o del préstamo "YYYY-MM-DD". */
  date: string;
  /** Tarjeta con la que se pagó. Sin valor = efectivo, débito o transferencia. */
  card?: string;
  /** Entidad que dio el préstamo (banco o billetera). Solo préstamos. */
  lender?: string;
  note?: string;
  /** Meses cuya cuota se marcó como pagada a mano. */
  paidMonths?: YM[];
  /** Si una cuota se pagó solo en parte: mes → monto pagado (en la moneda del plan). Sin entrada = se pagó completa. */
  paidAmounts?: Record<string, number>;
  /** Cambio local que todavía no llegó a la API. */
  unsynced?: 'create' | 'update';
}

export interface Categories {
  income: string[];
  expense: string[];
  investment: string[];
}

/** Una tarjeta propia. Se guarda solo en este dispositivo; los gastos la referencian por nombre. */
export interface CardInfo {
  name: string;
  bank?: string;
  /** Límite de compra en pesos, para ver cuánto del límite llevás usado. */
  limit?: number;
}

export interface WalletState {
  version: 1;
  movements: Movement[];
  plans: Plan[];
  categories: Categories;
  /** Tarjetas que se pueden elegir al cargar un gasto. */
  cards: CardInfo[];
  rates: Rates;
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
  /** Plata que se destina a inversiones ese mes (no cuenta como gasto). */
  invest: number;
  /** Cuotas y préstamos de ese mes que marcaste como pagados, en pesos (con lo pagado si fue parcial). */
  paid: number;
  balance: number;
}

/** Una cuota concreta de un plan en un mes dado. */
export interface InstallmentEntry {
  plan: Plan;
  number: number;
  /** Monto en pesos. */
  amount: number;
  /** Monto en la moneda del plan. */
  original: number;
  ym: YM;
}
