<script lang="ts">
  import { SERIES } from '../lib/series';

  /** interactive: cada tipo se puede tocar para filtrar la lista de abajo (no cambia el gráfico). */
  let { interactive = false, only = $bindable<string[]>([]) }: { interactive?: boolean; only?: string[] } = $props();

  const toggle = (k: string) => (only = only.includes(k) ? only.filter((x) => x !== k) : [...only, k]);
</script>

<div class="legend" role={interactive ? 'group' : undefined} aria-label={interactive ? 'Filtrar la lista de abajo por tipo' : undefined}>
  {#each SERIES as s (s.key)}
    {#if interactive}
      <button type="button" class="lg" aria-pressed={only.includes(s.key)} onclick={() => toggle(s.key)}>
        <span class="dot" style:background={s.color}></span>{s.label}
      </button>
    {:else}
      <span class="lg plain"><span class="dot" style:background={s.color}></span>{s.label}</span>
    {/if}
  {/each}
  {#each [{ key: 'income', label: 'Ingresos', cls: '' }, { key: 'invest', label: 'Inversión', cls: 'inv' }, { key: 'paid', label: 'Pagado', cls: 'paid' }] as s (s.key)}
    {#if interactive}
      <button type="button" class="lg" aria-pressed={only.includes(s.key)} onclick={() => toggle(s.key)}>
        <span class="dot line {s.cls}"></span>{s.label}
      </button>
    {:else}
      <span class="lg plain"><span class="dot line {s.cls}"></span>{s.label}</span>
    {/if}
  {/each}
  {#if interactive && only.length}
    <button type="button" class="reset" onclick={() => (only = [])}>Ver todos</button>
  {/if}
</div>

<style>
  .legend { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 10px; align-items: center; }
  .lg {
    display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 14px; border-radius: 999px;
    border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 600;
  }
  .lg.plain { border-color: transparent; padding: 0 4px; min-height: 0; color: var(--muted); font-weight: 500; }
  .lg[aria-pressed='true'] { background: var(--cobalt); border-color: var(--cobalt); color: var(--on-cobalt); }
  .dot { width: 10px; height: 10px; border-radius: 3px; flex: none; }
  .dot.line { height: 4px; width: 14px; border-radius: 2px; background: var(--s-income); }
  .dot.line.inv { background: var(--s-invest); }
  .dot.line.paid { background: var(--s-paid); }
  .reset { min-height: 38px; padding: 0 8px; border: 0; background: none; color: var(--cobalt); font-weight: 700; font-size: 14px; }
</style>
