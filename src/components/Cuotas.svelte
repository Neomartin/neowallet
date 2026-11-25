<script lang="ts">
  import PlanCard from './PlanCard.svelte';
  import PayDialog from './PayDialog.svelte';
  import { toARS } from '../lib/rates';
  import { installmentNumber, installmentsInMonth, planLastMonth, planProgress } from '../lib/calc';
  import Icon from './Icon.svelte';
  import { addMonths, currentYM, diffMonths, monthName, todayISO } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { wallet } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Plan } from '../lib/types';

  const now = currentYM();
  let mode = $state<'todas' | 'mes'>('todas');
  let month = $state(now);
  let view = $state<'active' | 'done' | 'all'>('active');
  /** Si hay un mes elegido, la lista muestra solo lo que se paga en ese mes. */
  let only = $state('');
  let kind = $state<'all' | 'cuotas' | 'prestamo'>('all');

  const withProg = $derived(wallet.state.plans.map((p) => ({ p, prog: planProgress(p, now) })));
  const list = $derived(
    withProg
      .filter(({ p, prog }) =>
        (kind === 'all' || p.type === kind) &&
        (only ? installmentNumber(p, only) > 0 : view === 'all' || (view === 'active' ? !prog.finished : prog.finished)),
      )
      .sort((a, b) => diffMonths(b.prog.lastMonth, a.prog.lastMonth))
      .map(({ p }) => p)
      .sort((a, b) => byPaid(isPaid(a, listView), isPaid(b, listView))),
  );
  const thisMonth = $derived(installmentsInMonth(wallet.state.plans, now, wallet.state.rates).reduce((s, e) => s + e.amount, 0));
  const remaining = $derived(
    withProg.reduce((s, x) => s + toARS(x.prog.remainingAmount, x.p.currency, x.p.fx, wallet.state.rates), 0),
  );
  const freeFrom = $derived.by(() => {
    const active = wallet.state.plans.filter((p) => !planProgress(p, now).finished);
    if (!active.length) return null;
    return active.map(planLastMonth).sort().at(-1)!;
  });

  const monthEntries = $derived(
    installmentsInMonth(wallet.state.plans, month, wallet.state.rates)
      .filter((e) => kind === 'all' || e.plan.type === kind)
      .sort((a, b) => b.amount - a.amount)
      .sort((a, b) => byPaid(isPaid(a.plan, month), isPaid(b.plan, month))),
  );
  const monthTotal = $derived(monthEntries.reduce((s, e) => s + e.amount, 0));
  const prevTotal = $derived(
    installmentsInMonth(wallet.state.plans, addMonths(month, -1), wallet.state.rates)
      .filter((e) => kind === 'all' || e.plan.type === kind)
      .reduce((s, e) => s + e.amount, 0),
  );
  const lastInMonth = $derived(monthEntries.filter((e) => e.number === e.plan.installments));
  const delta = $derived(monthTotal - prevTotal);
  const monthRemaining = $derived(
    wallet.state.plans
      .filter((p) => kind === 'all' || p.type === kind)
      .reduce((s, p) => {
        const pr = planProgress(p, month);
        const left = Math.max(0, pr.remainingCount - (pr.current ? 1 : 0));
        return s + toARS(left * p.installmentAmount, p.currency, p.fx, wallet.state.rates);
      }, 0),
  );
  const step = (n: number) => (month = addMonths(month, n));

  /** Mes que se mira en cada tarjeta de la lista "Todas hacia adelante". */
  const listView = $derived(only || now);
  const isPaid = (p: Plan, ym: string) => !!p.paidMonths?.includes(ym) && installmentNumber(p, ym) > 0;
  const byPaid = (a: boolean, b: boolean) => Number(a) - Number(b);

  /** Cuota que se está pagando (abre el diálogo). */
  let paying = $state<{ plan: Plan; ym: string } | null>(null);

  function onPayClick(p: Plan, ym: string) {
    if (isPaid(p, ym)) {
      wallet.unmarkPaid(p.id, ym);
      toasts.show('Se quitó la marca de pagada', { label: 'Deshacer', icon: 'repeat', run: () => wallet.markPaid(p.id, ym, p.paidAmounts?.[ym]) });
    } else {
      paying = { plan: p, ym };
    }
  }

  function confirmPay(amount: number, carry: boolean) {
    if (!paying) return;
    const { plan: p, ym } = paying;
    paying = null;
    wallet.markPaid(p.id, ym, amount);
    const missing = Math.round((p.installmentAmount - amount) * 100) / 100;
    if (!(carry && missing > 0)) {
      toasts.show(`Cuota de ${monthName(ym)} marcada como pagada`, { label: 'Deshacer', icon: 'repeat', run: () => wallet.unmarkPaid(p.id, ym) });
      return;
    }
    const title = p.description || (p.type === 'prestamo' ? 'Préstamo' : 'Cuota');
    void wallet.addPlan({
      type: p.type, description: `Refinanciado · ${title}`, category: p.category, principal: missing, installments: 1,
      installmentAmount: missing, currency: p.currency, fx: p.fx, firstMonth: addMonths(ym, 1), date: todayISO(),
      card: p.card, note: `Faltante de la cuota ${installmentNumber(p, ym)} de ${monthName(ym)}`,
    }, true);
    const created = wallet.state.plans.at(-1);
    toasts.show(`Pago registrado. El faltante pasó a ${monthName(addMonths(ym, 1))}`, {
      label: 'Deshacer', icon: 'repeat',
      run: () => { wallet.unmarkPaid(p.id, ym); if (created) wallet.removePlan(created.id); },
    });
  }

  function remove(p: Plan) {
    const r = wallet.removePlan(p.id);
    if (r) toasts.show('Plan de cuotas borrado', { label: 'Deshacer', run: () => wallet.restorePlan(r) });
  }
</script>

<div class="top">
  <h1>Cuotas y préstamos</h1>
  <button class="btn small" onclick={() => router.go('nuevo', { type: 'cuotas' })}>Cargar cuotas</button>
</div>

<dl class="totals">
  <div><dt>Este mes pagás</dt><dd class="num">{fmt(thisMonth)}</dd></div>
  <div><dt>Falta pagar en total</dt><dd class="num">{fmt(remaining)}</dd></div>
  <div><dt>Terminás todo en</dt><dd>{freeFrom ? monthName(freeFrom) : '—'}</dd></div>
</dl>


<div class="seg mode" role="group" aria-label="Vista">
  <button aria-pressed={mode === 'todas'} onclick={() => (mode = 'todas')}>Todas hacia adelante</button>
  <button aria-pressed={mode === 'mes'} onclick={() => (mode = 'mes')}>Por mes</button>
</div>

{#if mode === 'todas'}
  <div class="monthfilter" role="group" aria-label="Filtrar por mes">
    <span class="mf-label">Activas en</span>
    <button class="chipm" aria-pressed={only === ''} onclick={() => (only = '')}>Cualquier mes</button>
    <button class="chipm" aria-pressed={only === now} onclick={() => (only = only === now ? '' : now)}>Este mes</button>
    <button class="chipm" aria-pressed={only === addMonths(now, 1)} onclick={() => (only = only === addMonths(now, 1) ? '' : addMonths(now, 1))}>Mes siguiente</button>
    <input class="input mf-input" type="month" bind:value={only} aria-label="Elegir otro mes" />
  </div>
{/if}

<div class="filters">
  {#if mode === 'todas'}
  <div class="seg" role="group" aria-label="Estado" class:muted-seg={!!only}>
    <button aria-pressed={view === 'active'} onclick={() => (view = 'active')}>Activas</button>
    <button aria-pressed={view === 'done'} onclick={() => (view = 'done')}>Terminadas</button>
    <button aria-pressed={view === 'all'} onclick={() => (view = 'all')}>Todas</button>
  </div>
  {/if}
  <div class="seg" role="group" aria-label="Tipo">
    <button aria-pressed={kind === 'all'} onclick={() => (kind = 'all')}>Todo</button>
    <button aria-pressed={kind === 'cuotas'} onclick={() => (kind = 'cuotas')}>Compras</button>
    <button aria-pressed={kind === 'prestamo'} onclick={() => (kind = 'prestamo')}>Préstamos</button>
  </div>
</div>

{#if mode === 'mes'}
  <div class="monthnav">
    <button class="nav" aria-label="Mes anterior" onclick={() => step(-1)}><Icon name="chevL" size={20} /></button>
    <div class="mlabel">
      <strong>{monthName(month)}</strong>
      {#if month !== now}<button class="btn ghost small" onclick={() => (month = now)}>Volver a hoy</button>{/if}
    </div>
    <button class="nav" aria-label="Mes siguiente" onclick={() => step(1)}><Icon name="chevR" size={20} /></button>
  </div>
  <dl class="totals">
    <div><dt>Pagás en el mes</dt><dd class="num">{fmt(monthTotal)}</dd></div>
    <div><dt>Contra el mes anterior</dt><dd class="num" class:down={delta < 0} class:up={delta > 0}>{delta === 0 ? 'Igual' : (delta < 0 ? '−' : '+') + fmt(Math.abs(delta))}</dd></div>
    <div><dt>Falta después de este mes</dt><dd class="num">{fmt(monthRemaining)}</dd></div>
  </dl>
  {#if lastInMonth.length}
    <p class="small ending">Terminás de pagar {lastInMonth.map((e) => e.plan.description || 'un plan').join(', ')}.</p>
  {/if}
  {#if monthEntries.length}
    <div class="list">
      {#each monthEntries as e (e.plan.id)}
        <PlanCard plan={e.plan} at={month} ontogglepaid={() => onPayClick(e.plan, month)} onedit={() => router.go('nuevo', { plan: e.plan.id })} ondelete={() => remove(e.plan)} />
      {/each}
    </div>
  {:else}
    <div class="empty"><p>No hay cuotas ni préstamos para pagar en {monthName(month)}.</p></div>
  {/if}
{:else if list.length}
  {#if only}<p class="small muted onlynote">Las que se pagan en <b class="cap">{monthName(only)}</b>: {list.length}.</p>{/if}
  <div class="list">
    {#each list as p (p.id)}
      <PlanCard plan={p} at={only || undefined} ontogglepaid={() => onPayClick(p, listView)} onedit={() => router.go('nuevo', { plan: p.id })} ondelete={() => remove(p)} />
    {/each}
  </div>
{:else}
  <div class="empty">
    <p>{only ? `No hay cuotas ni préstamos que se paguen en ${monthName(only)}.` : view === 'done' ? 'Todavía no terminaste de pagar ningún plan.' : 'No hay cuotas ni préstamos para mostrar.'}</p>
    <div class="btns">
      <button class="btn small" onclick={() => router.go('nuevo', { type: 'cuotas' })}>Cargar compra en cuotas</button>
      <button class="btn ghost small" onclick={() => router.go('nuevo', { type: 'prestamo' })}>Cargar préstamo</button>
    </div>
  </div>
{/if}

{#if paying}
  <PayDialog plan={paying.plan} ym={paying.ym} onconfirm={confirmPay} onclose={() => (paying = null)} />
{/if}

<style>
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin: 8px 0 16px; }
  .totals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 0 0 16px; }
  .totals div { padding: 12px 14px; border-radius: var(--radius-m); background: var(--field); }
  .totals dt { font-size: 13px; color: var(--muted); }
  .totals dd { margin: 0; font-family: var(--font-display); font-size: clamp(16px, 3.5vw, 22px); font-weight: 700; text-transform: capitalize; }
  @media (max-width: 520px) {
    .totals { grid-template-columns: 1fr 1fr; }
    .totals div:last-child { grid-column: span 2; }
  }
  .monthfilter { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  .mf-label { font-weight: 600; color: var(--muted); font-size: 14px; }
  .chipm { min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 600; }
  .chipm[aria-pressed='true'] { background: var(--cobalt); border-color: var(--cobalt); color: #fff; }
  .mf-input { width: auto; min-height: 38px; padding: 0 10px; flex: 1 1 150px; }
  .muted-seg { opacity: 0.45; }
  .onlynote { margin: 0 0 10px; }
  .onlynote .cap { text-transform: capitalize; }
  .mode { margin-bottom: 12px; }
  .monthnav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
  .nav { width: 44px; height: 44px; border-radius: 50%; border: 0; background: var(--field); display: grid; place-items: center; color: var(--ink); }
  .mlabel { display: grid; justify-items: center; gap: 4px; }
  .mlabel strong { font-family: var(--font-display); font-size: clamp(20px, 5vw, 26px); text-transform: capitalize; }
  .up { color: var(--negative); }
  .down { color: var(--income); }
  .ending { margin: -4px 0 14px; color: var(--muted); }
  .filters { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
  .filters .seg { flex: 1 1 280px; }
  .list { display: grid; gap: 14px; }
  @media (min-width: 900px) { .list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .btns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
</style>
