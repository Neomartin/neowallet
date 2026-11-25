<script lang="ts">
  import PlanCard from './PlanCard.svelte';
  import RatesBar from './RatesBar.svelte';
  import { toARS } from '../lib/rates';
  import { installmentsInMonth, planLastMonth, planProgress } from '../lib/calc';
  import { currentYM, diffMonths, monthName } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { wallet } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Plan } from '../lib/types';

  const now = currentYM();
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

<div class="filters">
  <div class="seg" role="group" aria-label="Estado">
    <button aria-pressed={view === 'active'} onclick={() => (view = 'active')}>Activas</button>
    <button aria-pressed={view === 'done'} onclick={() => (view = 'done')}>Terminadas</button>
    <button aria-pressed={view === 'all'} onclick={() => (view = 'all')}>Todas</button>
  </div>
  <div class="seg" role="group" aria-label="Tipo">
    <button aria-pressed={kind === 'all'} onclick={() => (kind = 'all')}>Todo</button>
    <button aria-pressed={kind === 'cuotas'} onclick={() => (kind = 'cuotas')}>Compras</button>
    <button aria-pressed={kind === 'prestamo'} onclick={() => (kind = 'prestamo')}>Préstamos</button>
  </div>
</div>

{#if list.length}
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
  .ratesline { margin-bottom: 16px; }
  .filters { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
  .filters .seg { flex: 1 1 280px; }
  .list { display: grid; gap: 14px; }
  @media (min-width: 900px) { .list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .btns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
</style>
