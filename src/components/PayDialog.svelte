<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Icon from './Icon.svelte';
  import { installmentNumber } from '../lib/calc';
  import { addMonths, monthName } from '../lib/dates';
  import { fmtCur } from '../lib/format';
  import type { Plan } from '../lib/types';

  let { plan, ym, onconfirm, onclose }: {
    plan: Plan;
    ym: string;
    /** amount = lo que se pagó; carry = agregar el faltante el mes que viene. */
    onconfirm: (amount: number, carry: boolean) => void;
    onclose: () => void;
  } = $props();

  const full = $derived(plan.installmentAmount);
  let amount = $state<number | null>(untrack(() => plan.installmentAmount));
  let step = $state<1 | 2>(1);
  let input = $state<HTMLInputElement>();

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const value = $derived(Math.max(0, Math.min(full, amount ?? 0)));
  const pct = $derived(full > 0 ? Math.round((value / full) * 100) : 0);
  const missing = $derived(round2(full - value));
  const partial = $derived(value > 0 && missing > 0);
  const nextMonth = $derived(addMonths(ym, 1));
  const title = $derived(plan.description || (plan.type === 'prestamo' ? 'Préstamo' : 'Compra en cuotas'));

  onMount(() => input?.select());

  function onSlide(e: Event) {
    amount = round2((Number((e.currentTarget as HTMLInputElement).value) / 100) * full);
  }
  function next() {
    if (value <= 0) return;
    if (partial) step = 2;
    else onconfirm(full, false);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="back" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Registrar pago">
    <button class="x" aria-label="Cerrar" onclick={onclose}><Icon name="close" size={20} /></button>

    {#if step === 1}
      <h2>Registrar pago</h2>
      <p class="muted small sub">{title} · cuota {installmentNumber(plan, ym)} de {plan.installments} · <span class="cap">{monthName(ym)}</span></p>

      <label class="field">
        <span>Valor pagado (de {fmtCur(full, plan.currency)})</span>
        <input class="input big" type="number" inputmode="decimal" min="0" max={full} step="0.01" bind:value={amount} bind:this={input} />
      </label>

      <div class="slide">
        <input type="range" min="0" max="100" step="1" value={pct} oninput={onSlide} aria-label="Porcentaje de la cuota pagado" />
        <b class="num">{pct}%</b>
      </div>

      <p class="small status" class:warn={partial}>
        {#if value <= 0}Ingresá un valor mayor a cero.
        {:else if partial}Pago parcial: faltan <b class="num">{fmtCur(missing, plan.currency)}</b>.
        {:else}Cuota completa.{/if}
      </p>

      <div class="btns">
        <button class="btn ghost" onclick={onclose}>Cancelar</button>
        <button class="btn" disabled={value <= 0} onclick={next}>{partial ? 'Continuar' : 'Marcar pagada'}</button>
      </div>
    {:else}
      <h2>¿Agregar el faltante?</h2>
      <p class="sub">
        Pagaste <b class="num">{fmtCur(value, plan.currency)}</b> de <b class="num">{fmtCur(full, plan.currency)}</b>. Faltan <b class="num">{fmtCur(missing, plan.currency)}</b>.
      </p>
      <p class="small muted">
        Podemos sumar el faltante en <span class="cap">{monthName(nextMonth)}</span> como un registro nuevo, con los mismos datos y el nombre «Refinanciado · {title}».
      </p>
      <div class="btns col">
        <button class="btn" onclick={() => onconfirm(value, true)}>Agregar el faltante</button>
        <button class="btn ghost" onclick={() => onconfirm(value, false)}>Solo guardar el pago</button>
        <button class="btn ghost" onclick={() => (step = 1)}>Volver</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .back {
    position: fixed; inset: 0; z-index: 60; display: grid; align-items: end; justify-items: center;
    background: rgb(8 12 30 / 0.55); padding: 0;
  }
  @media (min-width: 600px) { .back { align-items: center; padding: 24px; } }
  .sheet {
    position: relative; width: min(460px, 100%); display: grid; gap: 14px; padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
    background: var(--surface); border-radius: 24px 24px 0 0; box-shadow: 0 -10px 40px -10px rgb(0 0 0 / 0.4); animation: up 0.2s ease-out;
  }
  @media (min-width: 600px) { .sheet { border-radius: 24px; } }
  @keyframes up { from { transform: translateY(24px); opacity: 0; } }
  h2 { margin: 0; font-size: 22px; padding-right: 36px; }
  .sub { margin: -6px 0 0; }
  .cap { text-transform: capitalize; }
  .x { position: absolute; top: 14px; right: 14px; width: 36px; height: 36px; border-radius: 50%; border: 0; background: var(--field); color: var(--ink); display: grid; place-items: center; }
  .slide { display: flex; align-items: center; gap: 14px; }
  .slide input { flex: 1; accent-color: var(--cobalt); height: 28px; }
  .slide b { min-width: 46px; text-align: right; font-family: var(--font-display); font-size: 18px; }
  .status { margin: 0; color: var(--muted); }
  .status.warn { color: var(--negative); }
  .btns { display: flex; gap: 10px; justify-content: flex-end; }
  .btns .btn { flex: 1; }
  .btns.col { flex-direction: column; }
</style>
