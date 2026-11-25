import { installmentNumber } from './calc';
import { addMonths, monthName, todayISO } from './dates';
import { wallet } from './store.svelte';
import { toasts } from './toast.svelte';
import type { Plan } from './types';

/** Pago de la cuota de un mes: lo usan Cuotas e Inicio, y el diálogo vive en App. */
class Pay {
  paying = $state<{ plan: Plan; ym: string } | null>(null);

  isPaid(p: Plan, ym: string) {
    return installmentNumber(p, ym) > 0 && !!p.paidMonths?.includes(ym);
  }

  /** Si ya estaba pagada, quita la marca; si no, abre el diálogo para registrar el pago. */
  request(plan: Plan, ym: string) {
    if (this.isPaid(plan, ym)) {
      const was = plan.paidAmounts?.[ym];
      wallet.unmarkPaid(plan.id, ym);
      toasts.show('Se quitó la marca de pagada', { label: 'Deshacer', icon: 'repeat', run: () => wallet.markPaid(plan.id, ym, was) });
    } else {
      this.paying = { plan, ym };
    }
  }

  close() {
    this.paying = null;
  }

  confirm(amount: number, carry: boolean) {
    if (!this.paying) return;
    const { plan: p, ym } = this.paying;
    this.paying = null;
    wallet.markPaid(p.id, ym, amount);
    const missing = Math.round((p.installmentAmount - amount) * 100) / 100;
    if (!(carry && missing > 0)) {
      toasts.show(`Cuota de ${monthName(ym)} marcada como pagada`, { label: 'Deshacer', icon: 'repeat', run: () => wallet.unmarkPaid(p.id, ym) });
      return;
    }
    const title = p.description || (p.type === 'prestamo' ? 'Préstamo' : 'Cuota');
    void wallet.addPlan(
      {
        type: p.type, description: `Refinanciado · ${title}`, category: p.category, principal: missing, installments: 1,
        installmentAmount: missing, currency: p.currency, fx: p.fx, firstMonth: addMonths(ym, 1), date: todayISO(),
        card: p.card, note: `Faltante de la cuota ${installmentNumber(p, ym)} de ${monthName(ym)}`,
      },
      true,
    );
    const created = wallet.state.plans.at(-1);
    toasts.show(`Pago registrado. El faltante pasó a ${monthName(addMonths(ym, 1))}`, {
      label: 'Deshacer', icon: 'repeat',
      run: () => {
        wallet.unmarkPaid(p.id, ym);
        if (created) wallet.removePlan(created.id);
      },
    });
  }
}

export const pay = new Pay();
