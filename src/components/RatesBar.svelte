<script lang="ts">
  import Icon from './Icon.svelte';
  import Spinner from './Spinner.svelte';
  import { SOURCES, rateTrend, rateWhen } from '../lib/rates';
  import { fmtRate } from '../lib/format';
  import { wallet } from '../lib/store.svelte';

  let { only }: { only?: 'USD' | 'UVA' } = $props();

  const items = $derived((['USD', 'UVA'] as const).filter((c) => !only || c === only));
  let open = $state<'USD' | 'UVA' | null>(null);
  let manual = $state<number | null>(null);

  const trend = rateTrend;

  const label = { USD: 'Dólar blue', UVA: 'UVA' };

  /** Monedas usadas por algún movimiento o plan sin cotización fija y sin cotización del día. */
  const missing = $derived(
    items.filter(
      (c) =>
        !wallet.state.rates[c] &&
        (wallet.state.movements.some((m) => m.currency === c && !m.fx) ||
          wallet.state.plans.some((p) => p.currency === c && !p.fx)),
    ),
  );

  const when = (c: 'USD' | 'UVA') => rateWhen(wallet.state.rates[c]);

  function toggle(c: 'USD' | 'UVA') {
    open = open === c ? null : c;
    manual = wallet.state.rates[c]?.value ?? null;
  }

  function saveManual(e: SubmitEvent) {
    e.preventDefault();
    if (open && manual && manual > 0) {
      wallet.setManualRate(open, manual);
      open = null;
    }
  }
</script>

<div class="rates">
  <div class="chips">
    {#each items as c}
      {@const r = wallet.state.rates[c]}
      {@const st = wallet.rateStatus[c]}
      <button class="chip {c.toLowerCase()}" class:active={open === c} class:warn={!r} onclick={() => toggle(c)} aria-expanded={open === c}>
        <span class="lbl">{label[c]}</span>
        <b class="num">{r ? fmtRate(r.value) : '—'}</b>
        {#if r && trend(r)}
          {@const t = trend(r)!}
          <span class="trend" class:upc={t.up} class:downc={!t.up} title={t.up ? 'Subió' : 'Bajó'}>
            <Icon name={t.up ? 'up' : 'down'} size={14} />{t.diff}
          </span>
        {/if}
        <span class="when small">
          {#if st === 'loading'}<Spinner size={12} /> actualizando…{:else}{when(c)}{/if}
        </span>
      </button>
    {/each}
  </div>

  {#if missing.length && !open}
    <p class="err small">
      Los montos en {missing.map((c) => (c === 'USD' ? 'dólares' : 'UVA')).join(' y ')} no se suman a los totales hasta que haya cotización. Tocá {missing.length > 1 ? 'cada una' : 'la cotización'} para cargarla.
    </p>
  {/if}

  {#if open}
    {@const r = wallet.state.rates[open]}
    {@const st = wallet.rateStatus[open]}
    {@const src = SOURCES[open]}
    <div class="panel">
      <div class="row">
        <p class="small">
          {#if r?.source === 'auto'}
            Fuente: {src.name}.{#if open === 'USD' && r.buy}&nbsp;Compra {fmtRate(r.buy)}, venta {fmtRate(r.value)} (usamos la de venta).{/if}
          {:else if r?.source === 'snapshot'}
            Último valor conocido ({when(open)}). {#if open === 'USD' && r.buy}Compra {fmtRate(r.buy)}, venta {fmtRate(r.value)}.{/if}
            Tocá Actualizar para pedirla de internet.
          {:else if r?.source === 'manual'}
            Cargada a mano. Tocá Actualizar para traerla de internet.
          {:else}
            Todavía no hay cotización.
          {/if}
        </p>
        <button class="btn small" disabled={st === 'loading'} onclick={() => wallet.refreshRates(true, open!)}>
          {#if st === 'loading'}<Spinner size={16} /> Actualizando{:else}<Icon name="repeat" size={16} /> Actualizar{/if}
        </button>
      </div>
      {#if st === 'error'}
        <p class="err small">
          {#if wallet.rateBlocked}Esta página no tiene acceso a internet (pasa cuando la abrís dentro de Claude), así que la cotización no se puede traer sola{r ? '; se usa el último valor conocido' : ''}.{:else}No se pudo consultar en internet{r ? '; se usa el último valor conocido' : ''}.{/if} Podés cargarla a mano; consultala en
          <a href={src.check} target="_blank" rel="noopener noreferrer">{src.checkName}</a>.
        </p>
      {/if}
      <form class="manual" onsubmit={saveManual}>
        <label class="field">
          <span>Cargar a mano (pesos por {open === 'USD' ? 'dólar' : 'UVA'})</span>
          <input class="input" type="number" inputmode="decimal" min="0" step="0.01" bind:value={manual} />
        </label>
        <button class="btn ghost" type="submit" disabled={!manual || manual <= 0}>Usar este valor</button>
      </form>
    </div>
  {/if}
</div>

<style>
  @property --a { syntax: '<angle>'; initial-value: 0deg; inherits: false; }
  @keyframes spin { to { --a: 360deg; } }
  .chip { position: relative; }
  .chip.usd::before, .chip.uva::before {
    content: ''; position: absolute; inset: -1.5px; border-radius: inherit; padding: 1.5px; pointer-events: none;
    --c1: #22c55e; --c2: #d9ffe6;
    background: conic-gradient(from var(--a), color-mix(in srgb, var(--c1) 25%, transparent) 0deg, var(--c1) 80deg, var(--c2) 150deg, var(--c1) 220deg, color-mix(in srgb, var(--c1) 25%, transparent) 320deg, color-mix(in srgb, var(--c1) 25%, transparent) 360deg);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude;
    animation: spin 6s linear infinite;
  }
  .chip.uva::before { --c1: #8b5cf6; --c2: #ede4ff; }
  @media (prefers-reduced-motion: reduce) { .chip.usd::before, .chip.uva::before { animation: none; } }
  .rates { display: grid; gap: 10px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip {
    flex: 1 1 160px; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: 10px;
    align-items: baseline; text-align: left; padding: 10px 14px; border-radius: var(--radius-m);
    border: 1.5px solid var(--line); background: var(--surface); min-height: 56px;
  }
  .chip.usd { --tone: light-dark(#1f8a4c, #4ade80); background: color-mix(in srgb, var(--tone) 12%, var(--surface)); border-color: color-mix(in srgb, var(--tone) 45%, var(--line)); }
  .chip.uva { --tone: light-dark(#6d4bd1, #b69cff); background: color-mix(in srgb, var(--tone) 12%, var(--surface)); border-color: color-mix(in srgb, var(--tone) 45%, var(--line)); }
  .chip.usd .lbl, .chip.uva .lbl { color: var(--tone); }
  .chip:hover { background: color-mix(in srgb, var(--tone, var(--muted)) 20%, var(--surface)); }
  .trend { grid-column: 1 / -1; justify-self: end; display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; font-weight: 700; }
  .upc { color: light-dark(#d62839, #ff6b78); }
  .downc { color: light-dark(#1f8a4c, #4ade80); }
  .chip.active { border-color: var(--tone, var(--cobalt)); }
  .chip.warn { border-style: dashed; }
  .lbl { font-size: 13px; color: var(--muted); font-weight: 600; }
  .chip b { font-family: var(--font-display); font-size: 18px; justify-self: end; }
  .when { grid-column: 1 / -1; color: var(--muted); font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; }
  @media (max-width: 420px) {
    .chip { padding: 10px 12px; column-gap: 6px; }
    .lbl { font-size: 12px; }
    .chip b { font-size: 16px; }
  }
  .panel { display: grid; gap: 12px; padding: 14px; border-radius: var(--radius-m); background: var(--field); }
  .row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
  .row p { flex: 1 1 220px; }
  .manual { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }
  .manual .field { flex: 1 1 200px; }
  .manual .input { background: var(--surface); }
  .err { color: var(--negative); }
  .err a { color: inherit; font-weight: 700; }
</style>
