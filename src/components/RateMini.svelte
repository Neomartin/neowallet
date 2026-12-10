<script lang="ts">
  import Icon from './Icon.svelte';
  import RatesBar from './RatesBar.svelte';
  import Spinner from './Spinner.svelte';
  import { rateTrend, rateWhen } from '../lib/rates';
  import { prefs, type RateKey } from '../lib/prefs.svelte';
  import { wallet } from '../lib/store.svelte';

  /** up: el panel se abre hacia arriba (para el riel lateral de escritorio). */
  let { up = false }: { up?: boolean } = $props();

  let open = $state(false);
  let root = $state<HTMLElement>();

  const key = $derived(prefs.headerRate);
  const r = $derived(wallet.state.rates[key]);
  const t = $derived(rateTrend(r));
  const loading = $derived(wallet.rateStatus[key] === 'loading');
  const OPTIONS: { k: RateKey; label: string }[] = [
    { k: 'USD', label: 'Dólar blue' },
    { k: 'UVA', label: 'UVA' },
  ];

  function onDoc(e: Event) {
    if (open && root && !root.contains(e.target as Node)) open = false;
  }
  function onKey(e: KeyboardEvent) {
    if (open && e.key === 'Escape') open = false;
  }
</script>

<svelte:window onpointerdown={onDoc} onkeydown={onKey} />

<div class="mini" bind:this={root}>
  <button class="pill {key.toLowerCase()}" class:warn={!r} class:loading aria-expanded={open} aria-label="Cotizaciones" onclick={() => (open = !open)}>
    <span class="badge" aria-hidden="true">{key === 'USD' ? '$' : 'UVA'}</span>
    <span class="stack">
      <span class="top">
        <b class="num">{r ? '$ ' + Math.round(r.value).toLocaleString('es-AR') : '—'}</b>
        {#if t}<span class="tr" class:upc={t.up} class:downc={!t.up}><Icon name={t.up ? 'up' : 'down'} size={11} /></span>{/if}
      </span>
      <span class="when">{rateWhen(r)}</span>
    </span>
    {#if loading}<span class="spin" role="status"><Spinner size={18} label="Actualizando" /></span>{/if}
  </button>

  {#if open}
    <div class="pop" class:up role="dialog" aria-label="Cotizaciones">
      <div class="seg" role="group" aria-label="Cotización que se ve en el encabezado">
        {#each OPTIONS as o}
          <button aria-pressed={key === o.k} onclick={() => prefs.setHeaderRate(o.k)}>{o.label}</button>
        {/each}
      </div>
      <p class="small muted hint">Elegí cuál se ve arriba. Se guarda en este dispositivo.</p>
      <RatesBar />
    </div>
  {/if}
</div>

<style>
  .mini { position: relative; }
  .pill {
    --tone: light-dark(#1f8a4c, #4ade80);
    display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 12px 0 6px; border-radius: 14px;
    border: 1px solid color-mix(in srgb, var(--tone) 40%, var(--line)); background: color-mix(in srgb, var(--tone) 12%, var(--surface));
    color: var(--ink); font-size: 12px; white-space: nowrap;
  }
  .pill { position: relative; }
  .pill.loading > :not(.spin) { opacity: 0.25; }
  .spin { position: absolute; inset: 0; display: grid; place-items: center; color: var(--tone); }
  .pill.uva { --tone: light-dark(#6d4bd1, #b69cff); }
  .pill.warn { border-style: dashed; }
  .badge {
    min-width: 24px; height: 24px; padding: 0 4px; border-radius: 999px; display: grid; place-items: center;
    background: var(--tone); color: light-dark(#fff, #121212); font-size: 11px; font-weight: 800; box-sizing: border-box;
  }
  .pill b { font-family: var(--font-display); font-size: 13px; }
  .tr { display: inline-flex; }
  .upc { color: light-dark(#d62839, #ff6b78); }
  .downc { color: light-dark(#1f8a4c, #4ade80); }
  .stack { display: grid; justify-items: start; line-height: 1.1; gap: 1px; }
  .top { display: inline-flex; align-items: center; gap: 3px; }
  .when { color: var(--muted); font-size: 10px; display: inline-flex; align-items: center; gap: 4px; }
  .pop {
    position: fixed; left: 50%; transform: translateX(-50%); top: 54px; z-index: 40; width: min(92vw, 380px); display: grid; gap: 10px;
    padding: 14px; border-radius: var(--radius-m); background: var(--surface); border: 1px solid var(--line);
    box-shadow: 0 18px 40px -16px rgb(0 0 0 / 0.4);
  }
  .pop.up { position: absolute; transform: none; top: auto; bottom: calc(100% + 8px); left: 0; }
  .hint { margin: -4px 0 0; }
</style>
