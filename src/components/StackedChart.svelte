<script lang="ts">
  import ZoomBar from './ZoomBar.svelte';
  import { Zoom } from '../lib/zoom.svelte';
  import { monthShort } from '../lib/dates';
  import { fmtCompact } from '../lib/format';
  import { SERIES } from '../lib/series';
  import type { MonthSummary, YM } from '../lib/types';

  let {
    data: all,
    height = 300,
    selected = $bindable<YM | null>(null),
    showIncome = true,
    compact = false,
    current,
  }: {
    data: MonthSummary[];
    height?: number;
    selected?: YM | null;
    showIncome?: boolean;
    compact?: boolean;
    current?: YM;
  } = $props();

  let width = $state(0);
  let host = $state<HTMLDivElement>();
  const zoom = new Zoom();
  $effect(() => zoom.setLen(all.length));
  const data = $derived(all.slice(zoom.start, zoom.start + (zoom.count || all.length)));

  const pad = $derived({ top: 14, right: 6, bottom: 26, left: compact ? 6 : 46 });
  const innerW = $derived(Math.max(0, width - pad.left - pad.right));
  const innerH = $derived(height - pad.top - pad.bottom);

  function niceMax(v: number) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * p;
  }

  const visible = SERIES;
  const incomeOn = $derived(showIncome);
  const stackTotal = (d: MonthSummary) => visible.reduce((t, s) => t + d[s.key], 0);
  const max = $derived(
    niceMax(Math.max(1, ...data.map((d) => Math.max(stackTotal(d), incomeOn ? d.income : 0, incomeOn ? d.invest : 0))) * 1.05),
  );
  const ticks = $derived([0, 0.25, 0.5, 0.75, 1].map((t) => t * max));
  const slot = $derived(data.length ? innerW / data.length : 0);
  const barW = $derived(Math.max(4, Math.min(44, slot * 0.62)));
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const labelEvery = $derived(slot < 34 ? (slot < 20 ? 3 : 2) : 1);

  const bars = $derived(
    data.map((d, i) => {
      const cx = pad.left + slot * i + slot / 2;
      let acc = 0;
      const segs = visible.map((s) => {
        const v = d[s.key];
        const y0 = y(acc);
        acc += v;
        const y1 = y(acc);
        return { color: s.color, y: y1, h: Math.max(0, y0 - y1), v };
      }).filter((s) => s.v > 0);
      return { d, cx, segs, top: y(acc) };
    }),
  );

  const incomePath = $derived(
    bars.map((b, i) => `${i ? 'L' : 'M'}${b.cx.toFixed(1)},${y(b.d.income).toFixed(1)}`).join(''),
  );

  /** Lo marcado como pagado: línea con área hasta la base. */
  const hasPaid = $derived(data.some((d) => d.paid > 0));
  const paidPath = $derived(
    bars.map((b, i) => `${i ? 'L' : 'M'}${b.cx.toFixed(1)},${y(b.d.paid).toFixed(1)}`).join(''),
  );
  const paidArea = $derived(
    bars.length
      ? `${paidPath}L${bars[bars.length - 1].cx.toFixed(1)},${y(0).toFixed(1)}L${bars[0].cx.toFixed(1)},${y(0).toFixed(1)}Z`
      : '',
  );

  const investPath = $derived(
    bars.map((b, i) => `${i ? 'L' : 'M'}${b.cx.toFixed(1)},${y(b.d.invest).toFixed(1)}`).join(''),
  );

  function pick(ym: YM) {
    if (zoom.dragged) return;
    selected = selected === ym ? null : ym;
  }

  function onKey(e: KeyboardEvent) {
    if (!data.length) return;
    const idx = Math.max(0, data.findIndex((d) => d.ym === selected));
    if (e.key === 'ArrowRight') { selected = data[Math.min(data.length - 1, idx + 1)].ym; e.preventDefault(); }
    if (e.key === 'ArrowLeft') { selected = data[Math.max(0, idx - 1)].ym; e.preventDefault(); }
  }
</script>

<ZoomBar {zoom} />
<div
  class="chart"
  bind:this={host}
  onwheel={(e) => host && zoom.wheel(e, pad.left, innerW, host)}
  onpointerdown={(e) => zoom.down(e)}
  onpointermove={(e) => host && zoom.move(e, slot, pad.left, innerW, host)}
  onpointerup={(e) => zoom.up(e)}
  onpointercancel={(e) => zoom.up(e)}
  style:height={height + 'px'}
  bind:clientWidth={width}
  role="toolbar"
  aria-label="Gastos por mes. Usá las flechas para recorrer los meses"
  tabindex="0"
  onkeydown={onKey}
>
  {#if width > 0}
    <svg {width} {height} aria-hidden="true">
      {#if !compact}
        {#each ticks as t}
          <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} class="grid" />
          <text x={pad.left - 8} y={y(t) + 4} text-anchor="end" class="tick">{fmtCompact(t)}</text>
        {/each}
      {:else}
        <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} class="grid" />
      {/if}

      {#each bars as b, i (b.d.ym)}
        {@const isSel = selected === b.d.ym}
        {@const dim = selected !== null && !isSel}
        <g class="bar" class:dim>
          <rect
            x={b.cx - slot / 2} y={pad.top} width={slot} height={innerH}
            class="hit" class:sel={isSel}
            role="button" tabindex="-1" aria-label={b.d.ym}
            onclick={() => pick(b.d.ym)}
            onkeydown={(e) => e.key === 'Enter' && pick(b.d.ym)}
          />
          {#each b.segs as s, k}
            {#if k === b.segs.length - 1}
              <!-- El último tramo solo redondea arriba, para que se vea como una sola barra apilada. -->
              {@const x0 = b.cx - barW / 2}
              {@const r = Math.min(6, barW / 4, s.h)}
              <path
                d={`M${x0},${s.y + s.h}V${s.y + r}A${r},${r} 0 0 1 ${x0 + r},${s.y}H${x0 + barW - r}A${r},${r} 0 0 1 ${x0 + barW},${s.y + r}V${s.y + s.h}Z`}
                fill={s.color} pointer-events="none"
              />
            {:else}
              <rect x={b.cx - barW / 2} y={s.y} width={barW} height={s.h} fill={s.color} pointer-events="none" />
            {/if}
          {/each}
          {#if i % labelEvery === 0}
            <text x={b.cx} y={height - 7} text-anchor="middle" class="xl" class:now={b.d.ym === current}>
              {monthShort(b.d.ym, !compact && (i === 0 || b.d.ym.endsWith('-01')))}
            </text>
          {/if}
        </g>
      {/each}

      {#if hasPaid}
        <path d={paidArea} class="paid-area" />
        <path d={paidPath} class="invest-halo" />
        <path d={paidPath} class="paid" />
        {#each bars as b}
          {#if b.d.paid > 0}<circle cx={b.cx} cy={y(b.d.paid)} r={compact || slot < 22 ? 2 : 3.5} class="paid-dot" />{/if}
        {/each}
      {/if}

      {#if incomeOn && data.some((d) => d.invest > 0)}
        <path d={investPath} class="invest-halo" />
        <path d={investPath} class="invest" />
        {#each bars as b}
          <circle cx={b.cx} cy={y(b.d.invest)} r={compact || slot < 22 ? 2 : 3.5} class="invest-dot" />
        {/each}
      {/if}

      {#if incomeOn && data.some((d) => d.income > 0)}
        <path d={incomePath} class="income" />
        {#each bars as b}
          <circle cx={b.cx} cy={y(b.d.income)} r={compact || slot < 22 ? 2 : 3.5} class="income-dot" />
        {/each}
      {/if}
    </svg>
  {/if}
</div>

<style>
  .chart { touch-action: pan-y; position: relative; width: 100%; outline: none; border-radius: 12px; }
  .chart:focus-visible { outline: 3px solid color-mix(in srgb, var(--cobalt) 45%, transparent); }
  svg { display: block; overflow: visible; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .tick { font-size: 11px; fill: var(--muted); font-variant-numeric: tabular-nums; }
  .xl { font-size: 11.5px; fill: var(--muted); font-weight: 500; }
  .xl.now { fill: var(--ink); font-weight: 800; }
  .hit { fill: transparent; cursor: pointer; outline: none; }
  .hit.sel { fill: color-mix(in srgb, var(--cobalt) 9%, transparent); }
  .bar { transition: opacity 0.15s; }
  .bar.dim { opacity: 0.45; }
  .income { fill: none; stroke: var(--s-income); stroke-width: 2.5; stroke-linejoin: round; pointer-events: none; }
  .invest-halo { fill: none; stroke: var(--surface); stroke-width: 5; stroke-linejoin: round; stroke-linecap: round; pointer-events: none; }
  .invest { fill: none; stroke: var(--s-invest); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; pointer-events: none; }
  .invest-dot { fill: var(--s-invest); stroke: var(--surface); stroke-width: 2.5; pointer-events: none; }
  .paid-area { fill: var(--s-paid); fill-opacity: 0.18; pointer-events: none; }
  .paid { fill: none; stroke: var(--s-paid); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; pointer-events: none; }
  .paid-dot { fill: var(--s-paid); stroke: var(--surface); stroke-width: 2.5; pointer-events: none; }
  .income-dot { fill: var(--surface); stroke: var(--s-income); stroke-width: 2; pointer-events: none; }
</style>
