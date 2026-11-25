<script lang="ts">
  import Icon from './Icon.svelte';
  import { planProgress, planTotal } from '../lib/calc';
  import { addMonths, currentYM, monthName, monthShort } from '../lib/dates';
  import { fmt, fmtCur } from '../lib/format';
  import { toARS } from '../lib/rates';
  import { wallet } from '../lib/store.svelte';
  import type { Plan } from '../lib/types';

  let { plan, onedit, ondelete, compact = false, at }: {
    plan: Plan;
    /** Mes desde el que se mira el plan (por defecto, el actual). */
    at?: string;
    onedit?: () => void;
    ondelete?: () => void;
    compact?: boolean;
  } = $props();

  const now = currentYM();
  const view = $derived(at ?? now);
  const isNow = $derived(view === now);
  const prog = $derived(planProgress(plan, view));
  const color = $derived(plan.type === 'prestamo' ? 'var(--s-loans)' : 'var(--s-cuotas)');
  const foreign = $derived(!!plan.currency && plan.currency !== 'ARS');
  const cuotaARS = $derived(toARS(plan.installmentAmount, plan.currency, plan.fx, wallet.state.rates));
  const pct = $derived(Math.round((prog.paid / plan.installments) * 100));
</script>

<article class="plan" class:compact style:--c={color}>
  <header>
    <div class="title">
      <h3>{plan.description || (plan.type === 'prestamo' ? 'Préstamo' : 'Compra en cuotas')}</h3>
      <p class="small muted">
        {plan.type === 'prestamo' ? 'Préstamo' : 'Cuotas'}{foreign ? ` en ${plan.currency === 'USD' ? 'dólares' : 'UVA'}` : ''} · {plan.category}{#if plan.card}&nbsp;· {plan.card}{/if}{#if plan.fx}&nbsp;· cotización fija {fmt(plan.fx)}{/if}{#if plan.type === 'prestamo' && plan.rate}&nbsp;· TNA {plan.rate}%{/if}
      </p>
    </div>
    <div class="amount">
      <strong class="num">{fmtCur(plan.installmentAmount, plan.currency)}</strong>
      <span class="small muted num">{foreign ? (cuotaARS > 0 ? `≈ ${fmt(cuotaARS)} por mes` : 'sin cotización') : 'por mes'}</span>
    </div>
  </header>

  <div class="pips" role="img" aria-label={`${prog.paid} de ${plan.installments} cuotas pagadas`}>
    {#each Array(plan.installments) as _, i}
      <span
        class="pip"
        class:paid={i < prog.paid}
        class:current={i + 1 === prog.current}
        title={`Cuota ${i + 1}: ${monthShort(addMonths(plan.firstMonth, i))}`}
      ></span>
    {/each}
  </div>

  <div class="facts small">
    {#if prog.notStarted}
      <span>Empieza en {monthName(plan.firstMonth)}</span>
    {:else if prog.finished}
      <span>Terminada en {monthName(prog.lastMonth)}</span>
    {:else}
      <span>Cuota <b class="num">{prog.current}</b> de {plan.installments} {isNow ? 'este mes' : 'en ' + monthName(view)}</span>
    {/if}
    {#if !prog.finished}
      <span class="muted">Termina en {monthName(prog.lastMonth)}</span>
    {/if}
  </div>

  {#if !compact}
    <dl class="stats">
      <div><dt>Total</dt><dd class="num">{fmtCur(planTotal(plan), plan.currency)}</dd></div>
      <div><dt>Falta pagar</dt><dd class="num">{fmtCur(prog.remainingAmount, plan.currency)}</dd></div>
      <div><dt>Pagado</dt><dd class="num">{pct}%</dd></div>
    </dl>
    {#if onedit || ondelete}
      <div class="actions">
        {#if onedit}<button class="btn ghost small" onclick={onedit}><Icon name="edit" size={18} /> Editar</button>{/if}
        {#if ondelete}<button class="btn danger small" onclick={ondelete}><Icon name="trash" size={18} /> Borrar</button>{/if}
      </div>
    {/if}
  {/if}
</article>

<style>
  .plan {
    display: grid; gap: 14px; padding: 18px; border-radius: var(--radius-l);
    background: var(--surface); box-shadow: var(--shadow);
    border-left: 5px solid var(--c);
  }
  .plan.compact { padding: 14px 16px; gap: 10px; box-shadow: none; background: var(--field); }
  header { display: flex; justify-content: space-between; gap: 12px; align-items: start; }
  .title { display: grid; gap: 2px; }
  .amount { display: grid; justify-items: end; text-align: right; }
  .amount strong { font-family: var(--font-display); font-size: 20px; font-weight: 800; }
  .pips { display: flex; flex-wrap: wrap; gap: 4px; }
  .pip {
    flex: 1 0 12px; max-width: 28px; height: 10px; border-radius: 3px;
    background: color-mix(in srgb, var(--c) 16%, var(--field));
  }
  .compact .pip { background: color-mix(in srgb, var(--c) 16%, var(--surface)); }
  .pip.paid { background: var(--c); }
  .pip.current { background: color-mix(in srgb, var(--c) 55%, transparent); outline: 2px solid var(--c); outline-offset: 1px; }
  .facts { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 8px; margin: 0; }
  .stats div { background: var(--field); border-radius: var(--radius-s); padding: 8px 10px; }
  dt { font-size: 12.5px; color: var(--muted); }
  dd { margin: 0; font-weight: 700; font-size: 15px; }
  .actions { display: flex; gap: 8px; justify-content: flex-end; }
</style>
