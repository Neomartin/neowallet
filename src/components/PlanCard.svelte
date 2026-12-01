<script lang="ts">
  import Icon from './Icon.svelte';
  import PctRing from './PctRing.svelte';
  import { installmentNumber, planProgress, planTotal } from '../lib/calc';
  import { addMonths, currentYM, monthName, monthShort } from '../lib/dates';
  import { fmt, fmtCur } from '../lib/format';
  import { lenderColor } from '../lib/lenders';
  import { toARS } from '../lib/rates';
  import { wallet } from '../lib/store.svelte';
  import type { Plan } from '../lib/types';

  let { plan, onedit, ondelete, ontogglepaid, compact = false, at }: {
    plan: Plan;
    /** Marcar o desmarcar como pagada la cuota del mes que se está mirando. */
    ontogglepaid?: () => void;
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
  /** ¿Esta cuota aplica en el mes que se mira, y ya la marcaste como pagada? */
  const hasCuota = $derived(installmentNumber(plan, view) > 0);
  const markedPaid = $derived(hasCuota && !!plan.paidMonths?.includes(view));
  const partialPaid = $derived(markedPaid ? (plan.paidAmounts?.[view] ?? null) : null);
  /** Pagado hasta ahora: cuotas de meses anteriores al que se mira, más lo marcado a mano (completo o parcial). */
  const paidSum = $derived.by(() => {
    let sum = 0;
    for (let i = 0; i < plan.installments; i++) {
      const ym = addMonths(plan.firstMonth, i);
      if (plan.paidMonths?.includes(ym)) sum += plan.paidAmounts?.[ym] ?? plan.installmentAmount;
      else if (ym < view) sum += plan.installmentAmount;
    }
    return sum;
  });
  const pct = $derived(Math.round((paidSum / planTotal(plan)) * 100));
  const leftAmount = $derived(Math.max(0, planTotal(plan) - paidSum));
</script>

<article class="plan" class:compact class:paid={markedPaid && !compact} style:--c={color}>
  <header>
    <div class="title">
      <h3>{plan.description || (plan.type === 'prestamo' ? 'Préstamo' : 'Compra en cuotas')}{#if plan.lender}<span class="lender" style:--lc={lenderColor(plan.lender)}>{plan.lender}</span>{/if}</h3>
      <p class="small muted">
        {plan.type === 'prestamo' ? 'Préstamo' : 'Cuotas'}{foreign ? ` en ${plan.currency === 'USD' ? 'dólares' : 'UVA'}` : ''} · {plan.category}{#if plan.card}&nbsp;· {plan.card}{/if}{#if plan.fx}&nbsp;· cotización fija {fmt(plan.fx)}{/if}{#if plan.type === 'prestamo' && plan.rate}&nbsp;· TNA {plan.rate}%{/if}
      </p>
    </div>
    <div class="amount">
      <strong class="num">{fmtCur(plan.installmentAmount, plan.currency)}</strong>
      <span class="small muted num">{foreign ? (cuotaARS > 0 ? `≈ ${fmt(cuotaARS)} por mes` : 'sin cotización') : 'por mes'}</span>
    </div>
  </header>

  {#if markedPaid && !compact}
    <p class="paidnote small"><Icon name="check" size={16} /> {#if partialPaid}Pagaste {fmtCur(partialPaid, plan.currency)} de {fmtCur(plan.installmentAmount, plan.currency)} · cuota {installmentNumber(plan, view)} de {plan.installments} en {monthName(view)}{:else}Cuota {installmentNumber(plan, view)} de {plan.installments} pagada en {monthName(view)}{/if}</p>
  {:else}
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
  {/if}

  {#if !compact}
    {#if !markedPaid}
      <dl class="stats">
        <div><dt>Total</dt><dd class="num">{fmtCur(planTotal(plan), plan.currency)}</dd></div>
        <div><dt>Falta pagar</dt><dd class="num">{fmtCur(leftAmount, plan.currency)}</dd></div>
      </dl>
    {/if}
    <div class="foot">
      <PctRing {pct} size={60} />
      {#if onedit || ondelete || (ontogglepaid && hasCuota)}
        <div class="actions">
          {#if ontogglepaid && hasCuota}
            <button class="btn small paidbtn" class:on={markedPaid} aria-pressed={markedPaid} aria-label={markedPaid ? 'Quitar la marca de pagada' : 'Registrar pago'} title={markedPaid ? 'Quitar la marca de pagada' : 'Registrar pago'} onclick={ontogglepaid}>
              <Icon name="check" size={18} /><span class="lbl">{markedPaid ? (partialPaid ? 'Parcial' : 'Pagada') : 'Pagar'}</span>
            </button>
          {/if}
          {#if onedit}<button class="btn ghost small" aria-label="Editar" title="Editar" onclick={onedit}><Icon name="edit" size={18} /><span class="lbl">Editar</span></button>{/if}
          {#if ondelete}<button class="btn danger small" aria-label="Borrar" title="Borrar" onclick={ondelete}><Icon name="trash" size={18} /><span class="lbl">Borrar</span></button>{/if}
        </div>
      {/if}
    </div>
  {/if}
</article>

<style>
  .plan {
    display: grid; gap: 14px; padding: 18px; border-radius: var(--radius-l);
    background: var(--surface); box-shadow: var(--shadow);
    border-left: 5px solid var(--c);
  }
  .plan.compact { padding: 14px 16px; gap: 10px; box-shadow: none; background: var(--field); }
  .lender {
    display: inline-block; vertical-align: middle; margin-left: 8px; padding: 2px 8px; border-radius: 999px;
    font-family: var(--font-body, inherit); font-size: 11.5px; font-weight: 700; line-height: 1.5; letter-spacing: 0.01em;
    color: color-mix(in srgb, var(--lc) 72%, var(--ink)); background: color-mix(in srgb, var(--lc) 14%, transparent);
    border: 1px solid color-mix(in srgb, var(--lc) 35%, transparent); white-space: nowrap;
  }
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
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .actions { display: flex; gap: 8px; justify-content: flex-end; }
  .actions .btn { display: inline-flex; align-items: center; gap: 6px; }
  .paidbtn.on { background: color-mix(in srgb, var(--income) 18%, var(--surface)); color: var(--income); box-shadow: inset 0 0 0 1.5px var(--income); }
  .paidnote { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--income); font-weight: 700; }
  /* Pagada este mes: se ve atenuada y con menos datos, pero se puede deshacer. */
  .plan.paid { border-left-color: color-mix(in srgb, var(--c) 35%, var(--line)); background: color-mix(in srgb, var(--surface) 70%, var(--field)); box-shadow: none; }
  .plan.paid header, .plan.paid :global(.ring) { opacity: 0.55; }
  .plan.paid h3 { text-decoration: line-through; text-decoration-thickness: 1px; }
  /* Si la tarjeta es angosta (celular o dos columnas), los botones son solo iconos. */
  .plan { container-type: inline-size; }
  .actions .lbl { white-space: nowrap; }
  /* En el celular, "Pagar" también es solo el icono. */
  @media (max-width: 600px) {
    .actions .paidbtn { width: 42px; min-height: 42px; padding: 0; justify-content: center; }
    .actions .paidbtn .lbl { display: none; }
  }
  @container (max-width: 470px) {
    .actions .btn:not(.paidbtn) { width: 42px; min-height: 42px; padding: 0; justify-content: center; }
    .actions .btn:not(.paidbtn) .lbl { display: none; }
  }
</style>
