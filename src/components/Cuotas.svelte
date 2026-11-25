<script lang="ts">
  import PlanCard from './PlanCard.svelte';
  import RatesBar from './RatesBar.svelte';
  import { toARS } from '../lib/rates';
  import { installmentsInMonth, planLastMonth, planProgress } from '../lib/calc';
  import Icon from './Icon.svelte';
  import { addMonths, currentYM, diffMonths, monthName } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { wallet } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Plan } from '../lib/types';

  const now = currentYM();
  let mode = $state<'todas' | 'mes'>('todas');
  let month = $state(now);
  let view = $state<'active' | 'done' | 'all'>('active');
  let kind = $state<'all' | 'cuotas' | 'prestamo'>('all');

  const withProg = $derived(wallet.state.plans.map((p) => ({ p, prog: planProgress(p, now) })));
  const list = $derived(
    withProg
      .filter(({ p, prog }) =>
        (kind === 'all' || p.type === kind) &&
        (view === 'all' || (view === 'active' ? !prog.finished : prog.finished)),
      )
      .sort((a, b) => diffMonths(b.prog.lastMonth, a.prog.lastMonth))
      .map(({ p }) => p),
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
      .sort((a, b) => b.amount - a.amount),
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

{#if wallet.state.plans.some((p) => p.currency)}<div class="ratesline"><RatesBar /></div>{/if}

<div class="seg mode" role="group" aria-label="Vista">
  <button aria-pressed={mode === 'todas'} onclick={() => (mode = 'todas')}>Todas hacia adelante</button>
  <button aria-pressed={mode === 'mes'} onclick={() => (mode = 'mes')}>Por mes</button>
</div>

<div class="filters">
  {#if mode === 'todas'}
  <div class="seg" role="group" aria-label="Estado">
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
        <PlanCard plan={e.plan} at={month} onedit={() => router.go('nuevo', { plan: e.plan.id })} ondelete={() => remove(e.plan)} />
      {/each}
    </div>
  {:else}
    <div class="empty"><p>No hay cuotas ni préstamos para pagar en {monthName(month)}.</p></div>
  {/if}
{:else if list.length}
  <div class="list">
    {#each list as p (p.id)}
      <PlanCard plan={p} onedit={() => router.go('nuevo', { plan: p.id })} ondelete={() => remove(p)} />
    {/each}
  </div>
{:else}
  <div class="empty">
    <p>{view === 'done' ? 'Todavía no terminaste de pagar ningún plan.' : 'No hay cuotas ni préstamos para mostrar.'}</p>
    <div class="btns">
      <button class="btn small" onclick={() => router.go('nuevo', { type: 'cuotas' })}>Cargar compra en cuotas</button>
      <button class="btn ghost small" onclick={() => router.go('nuevo', { type: 'prestamo' })}>Cargar préstamo</button>
    </div>
  </div>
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
  .mode { margin-bottom: 12px; }
  .monthnav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
  .nav { width: 44px; height: 44px; border-radius: 50%; border: 0; background: var(--field); display: grid; place-items: center; color: var(--ink); }
  .mlabel { display: grid; justify-items: center; gap: 4px; }
  .mlabel strong { font-family: var(--font-display); font-size: clamp(20px, 5vw, 26px); text-transform: capitalize; }
  .up { color: var(--negative); }
  .down { color: var(--income); }
  .ending { margin: -4px 0 14px; color: var(--muted); }
  .ratesline { margin-bottom: 16px; }
  .filters { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
  .filters .seg { flex: 1 1 280px; }
  .list { display: grid; gap: 14px; }
  @media (min-width: 900px) { .list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .btns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
</style>
