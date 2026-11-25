<script lang="ts">
  import { chartFilter } from '../lib/chartFilter.svelte';
  import { SERIES } from '../lib/series';

  let { showIncome = true }: { showIncome?: boolean } = $props();
  const items = $derived([
    ...SERIES.map((s) => ({ key: s.key as string, label: s.label, color: s.color, line: false })),
    ...(showIncome ? [{ key: 'income', label: 'Ingresos', color: 'var(--s-income)', line: true }] : []),
  ]);
</script>

<div class="legend" role="group" aria-label="Qué mostrar en el gráfico">
  {#each items as it (it.key)}
    <button type="button" class="lg" aria-pressed={chartFilter.shown(it.key)} onclick={() => chartFilter.toggle(it.key)}>
      <span class="dot" class:line={it.line} style:background={it.color}></span>{it.label}
    </button>
  {/each}
  {#if chartFilter.hidden.length}
    <button type="button" class="reset" onclick={() => chartFilter.reset()}>Mostrar todo</button>
  {/if}
</div>

<style>
  .legend { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 10px; }
  .lg {
    display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 14px; border-radius: 999px;
    border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 600;
  }
  .lg[aria-pressed='false'] { background: transparent; color: var(--muted); text-decoration: line-through; }
  .lg[aria-pressed='false'] .dot { opacity: 0.3; }
  .dot { width: 10px; height: 10px; border-radius: 3px; flex: none; }
  .dot.line { height: 4px; width: 14px; border-radius: 2px; }
  .reset { min-height: 38px; padding: 0 8px; border: 0; background: none; color: var(--cobalt); font-weight: 700; font-size: 14px; }
</style>
