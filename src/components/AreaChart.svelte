<script lang="ts">
  import ZoomBar from './ZoomBar.svelte';
  import { Zoom } from '../lib/zoom.svelte';
  import { monthShort } from '../lib/dates';
  import { fmtCompact } from '../lib/format';
  import type { MonthSummary, YM } from '../lib/types';

  let {
    data: all,
    height = 240,
    selected = $bindable<YM | null>(null),
    current,
  }: { data: MonthSummary[]; height?: number; selected?: YM | null; current?: YM } = $props();

  let width = $state(0);
  let host = $state<HTMLDivElement>();
  const zoom = new Zoom();
  $effect(() => zoom.setLen(all.length));
  const data = $derived(all.slice(zoom.start, zoom.start + (zoom.count || all.length)));
  const pad = { top: 14, right: 10, bottom: 26, left: 46 };
  const innerW = $derived(Math.max(0, width - pad.left - pad.right));
  const innerH = $derived(height - pad.top - pad.bottom);

  function niceMax(v: number) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  const max = $derived(niceMax(Math.max(1, ...data.map((d) => Math.max(d.income, d.expenses, d.invest))) * 1.05));
  const ticks = $derived([0, 0.25, 0.5, 0.75, 1].map((t) => t * max));
  const step = $derived(data.length > 1 ? innerW / (data.length - 1) : 0);
  const x = (i: number) => pad.left + (data.length > 1 ? step * i : innerW / 2);
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const labelEvery = $derived(step < 34 ? (step < 20 ? 3 : 2) : 1);

  const line = (key: 'income' | 'expenses' | 'invest') => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join('');
  const area = (key: 'income' | 'expenses' | 'invest') =>
    data.length ? `${line(key)}L${x(data.length - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z` : '';

  const hasInvest = $derived(data.some((d) => d.invest > 0));
  const pick = (ym: YM) => {
    if (zoom.dragged) return;
    selected = selected === ym ? null : ym;
  };
  const selIdx = $derived(data.findIndex((d) => d.ym === selected));
</script>

<ZoomBar {zoom} />
<div
  class="area"
  role="group"
  aria-label="Gráfico de ingresos, gastos e inversión. Ctrl y rueda, o pellizcar, para acercar"
  bind:this={host}
  onwheel={(e) => host && zoom.wheel(e, pad.left, innerW, host)}
  onpointerdown={(e) => zoom.down(e)}
  onpointermove={(e) => host && zoom.move(e, step, pad.left, innerW, host)}
  onpointerup={(e) => zoom.up(e)}
  onpointercancel={(e) => zoom.up(e)}
  style:height={height + 'px'}
  bind:clientWidth={width}
>
  {#if width > 0}
    <svg {width} {height} role="group" aria-label="Ingresos y gastos por mes">
      {#each ticks as t}
        <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} class="grid" />
        <text x={pad.left - 8} y={y(t) + 4} text-anchor="end" class="tick">{fmtCompact(t)}</text>
      {/each}

      <path d={area('income')} class="fill inc" />
      <path d={area('expenses')} class="fill exp" />
      {#if hasInvest}<path d={area('invest')} class="fill inv" />{/if}
      <path d={line('income')} class="ln inc" />
      <path d={line('expenses')} class="ln exp" />
      {#if hasInvest}<path d={line('invest')} class="halo" /><path d={line('invest')} class="ln inv" />{/if}

      {#if selIdx >= 0}
        <line x1={x(selIdx)} x2={x(selIdx)} y1={pad.top} y2={pad.top + innerH} class="guide" />
        <circle cx={x(selIdx)} cy={y(data[selIdx].income)} r="5" class="dot inc" />
        <circle cx={x(selIdx)} cy={y(data[selIdx].expenses)} r="5" class="dot exp" />
        {#if hasInvest}<circle cx={x(selIdx)} cy={y(data[selIdx].invest)} r="5" class="dot inv" />{/if}
      {/if}

      {#each data as d, i (d.ym)}
        <rect
          x={x(i) - Math.max(step, 24) / 2} y={pad.top} width={Math.max(step, 24)} height={innerH}
          class="hit" role="button" tabindex="-1" aria-label={d.ym}
          onclick={() => pick(d.ym)} onkeydown={(e) => e.key === 'Enter' && pick(d.ym)}
        />
        {#if i % labelEvery === 0}
          <text x={x(i)} y={height - 7} text-anchor="middle" class="xl" class:now={d.ym === current}>{monthShort(d.ym, i === 0 || d.ym.endsWith('-01'))}</text>
        {/if}
      {/each}
    </svg>
  {/if}
</div>

<style>
  .area { width: 100%; touch-action: pan-y; }
  svg { display: block; overflow: visible; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .tick { font-size: 11px; fill: var(--muted); font-variant-numeric: tabular-nums; }
  .xl { font-size: 11.5px; fill: var(--muted); font-weight: 500; }
  .xl.now { fill: var(--ink); font-weight: 800; }
  .fill.inc { fill: color-mix(in srgb, var(--s-income) 22%, transparent); }
  .fill.exp { fill: color-mix(in srgb, var(--s-cuotas) 22%, transparent); }
  .ln { fill: none; stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
  .ln.inc { stroke: var(--s-income); }
  .ln.exp { stroke: var(--s-cuotas); }
  .ln.inv { stroke: var(--s-invest); }
  .halo { fill: none; stroke: var(--surface); stroke-width: 5; stroke-linejoin: round; stroke-linecap: round; }
  .fill.inv { fill: color-mix(in srgb, var(--s-invest) 28%, transparent); }
  .dot.inv { fill: var(--s-invest); }
  .guide { stroke: var(--muted); stroke-dasharray: 3 3; }
  .dot { stroke: var(--surface); stroke-width: 2; }
  .dot.inc { fill: var(--s-income); }
  .dot.exp { fill: var(--s-cuotas); }
  .hit { fill: transparent; cursor: pointer; outline: none; }
</style>
