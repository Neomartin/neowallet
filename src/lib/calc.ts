import { addMonths, diffMonths, monthRange, ymOf } from './dates';
import { toARS } from './rates';
import type { InstallmentEntry, Movement, MonthSummary, Plan, Rates, WalletState, YM } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100 || 0;

/** Cuota fija sin interés: total / cantidad de cuotas. */
export function fixedInstallment(total: number, n: number): number {
  if (!n || n < 1) return 0;
  return round2(total / n);
}

/**
 * Cuota de un préstamo con sistema francés.
 * @param principal capital prestado
 * @param annualRate tasa nominal anual en % (TNA)
 * @param n cantidad de cuotas mensuales
 */
export function frenchInstallment(principal: number, annualRate: number, n: number): number {
  if (!n || n < 1) return 0;
  const i = annualRate / 100 / 12;
  if (!i) return round2(principal / n);
  return round2((principal * i) / (1 - Math.pow(1 + i, -n)));
}

/** Tabla de amortización (sistema francés). */
export function amortization(principal: number, annualRate: number, n: number) {
  const i = annualRate / 100 / 12;
  const cuota = frenchInstallment(principal, annualRate, n);
  let balance = principal;
  const rows: { number: number; installment: number; interest: number; capital: number; balance: number }[] = [];
  for (let k = 1; k <= n; k++) {
    const interest = round2(balance * i);
    const capital = k === n ? round2(balance) : round2(cuota - interest);
    balance = round2(balance - capital);
    rows.push({ number: k, installment: cuota, interest, capital, balance: Math.max(0, balance) });
  }
  return rows;
}

export function planTotal(p: Plan): number {
  return round2(p.installmentAmount * p.installments);
}

export function planLastMonth(p: Plan): YM {
  return addMonths(p.firstMonth, p.installments - 1);
}

/** Número de cuota (1..n) que corresponde a un mes, o 0 si no hay. */
export function installmentNumber(p: Plan, ym: YM): number {
  const idx = diffMonths(p.firstMonth, ym);
  return idx >= 0 && idx < p.installments ? idx + 1 : 0;
}

export function installmentsInMonth(plans: Plan[], ym: YM, rates: Rates): InstallmentEntry[] {
  const out: InstallmentEntry[] = [];
  for (const plan of plans) {
    const number = installmentNumber(plan, ym);
    if (number)
      out.push({
        plan,
        number,
        original: plan.installmentAmount,
        amount: toARS(plan.installmentAmount, plan.currency, plan.fx, rates),
        ym,
      });
  }
  return out;
}

/** Progreso de un plan visto desde un mes: las cuotas de meses anteriores cuentan como pagadas. */
export function planProgress(p: Plan, now: YM) {
  const elapsed = diffMonths(p.firstMonth, now);
  const paid = Math.max(0, Math.min(p.installments, elapsed));
  const current = installmentNumber(p, now);
  const remainingCount = p.installments - paid;
  return {
    paid,
    current,
    remainingCount,
    remainingAmount: round2(remainingCount * p.installmentAmount),
    lastMonth: planLastMonth(p),
    finished: elapsed >= p.installments,
    notStarted: elapsed < 0,
  };
}

/** Mes en que se paga un movimiento (o el primero, si es fijo). */
export function billingMonth(m: Movement): YM {
  return m.billMonth || ymOf(m.date);
}

/** Monto de un movimiento en pesos. */
export function movementARS(m: Movement, rates: Rates): number {
  return toARS(m.amount, m.currency, m.fx, rates);
}

/** ¿El movimiento aplica en ese mes? */
export function movementInMonth(m: Movement, ym: YM): boolean {
  const start = billingMonth(m);
  if (!m.recurring) return start === ym;
  if (diffMonths(start, ym) < 0) return false;
  return !m.endMonth || diffMonths(ym, m.endMonth) >= 0;
}

export function summarize(state: WalletState, ym: YM): MonthSummary {
  let income = 0, fixed = 0, variable = 0, cuotas = 0, loans = 0, invest = 0, paid = 0;
  for (const m of state.movements) {
    if (!movementInMonth(m, ym)) continue;
    const v = movementARS(m, state.rates);
    if (m.kind === 'income') income += v;
    else if (m.kind === 'investment') invest += v;
    else if (m.recurring) fixed += v;
    else variable += v;
  }
  for (const e of installmentsInMonth(state.plans, ym, state.rates)) {
    if (e.plan.type === 'prestamo') loans += e.amount;
    else cuotas += e.amount;
    if (e.plan.paidMonths?.includes(ym)) {
      const partial = e.plan.paidAmounts?.[ym];
      paid += partial !== undefined ? toARS(partial, e.plan.currency, e.plan.fx, state.rates) : e.amount;
    }
  }
  const expenses = fixed + variable + cuotas + loans;
  return {
    ym,
    income: round2(income),
    fixed: round2(fixed),
    variable: round2(variable),
    cuotas: round2(cuotas),
    loans: round2(loans),
    expenses: round2(expenses),
    invest: round2(invest),
    paid: round2(paid),
    balance: round2(income - expenses),
  };
}

/**
 * Proyección hacia adelante. Los gastos variables (únicos) de meses futuros solo cuentan
 * si ya están cargados; los fijos, cuotas y préstamos se proyectan solos.
 */
export function projection(state: WalletState, from: YM, count: number): MonthSummary[] {
  return monthRange(from, count).map((ym) => summarize(state, ym));
}

/** Planes que terminan dentro de la ventana, ordenados por mes de fin. */
export function endingPlans(plans: Plan[], from: YM, count: number) {
  const to = addMonths(from, count - 1);
  return plans
    .map((p) => ({ plan: p, last: planLastMonth(p) }))
    .filter(({ last }) => diffMonths(from, last) >= 0 && diffMonths(last, to) >= 0)
    .sort((a, b) => diffMonths(b.last, a.last));
}
