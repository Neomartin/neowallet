<script lang="ts">
  import { fmt } from '../lib/format';

  export interface Slice { key: string; label: string; value: number; color: string }
  let { slices, selected = [], ontoggle, size = 168, caption = 'Gastos' }: {
    slices: Slice[];
    selected?: string[];
    ontoggle?: (key: string) => void;
    size?: number;
    caption?: string;
  } = $props();

  const total = $derived(slices.reduce((t, s) => t + s.value, 0));
  const r = $derived(size / 2 - 14);
  const C = $derived(2 * Math.PI * r);
  const arcs = $derived.by(() => {
    let acc = 0;
    return slices.map((s) => {
      const len = total > 0 ? (s.value / total) * C : 0;
      const a = { s, len, off: -acc };
      acc += len;
      return a;
    });
  });
  const picked = $derived(slices.filter((s) => selected.includes(s.key)).reduce((t, s) => t + s.value, 0));
</script>

<div class="donut-wrap">
  <svg width={size} height={size} viewBox="0 0 {size} {size}" role="img" aria-label="Gastos por categoría">
    <circle cx={size / 2} cy={size / 2} r={r} class="track" />
    <g transform="rotate(-90 {size / 2} {size / 2})">
      {#each arcs as a (a.s.key)}
        {#if a.len > 0}
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={a.s.color} stroke-width="22"
            stroke-dasharray="{Math.max(0, a.len - 2)} {C}" stroke-dashoffset={a.off}
            class="arc" class:dim={selected.length > 0 && !selected.includes(a.s.key)}
          />
        {/if}
      {/each}
    </g>
    <text x="50%" y="46%" text-anchor="middle" class="cap">{selected.length ? 'Elegido' : caption}</text>
    <text x="50%" y="59%" text-anchor="middle" class="tot">{fmt(selected.length ? picked : total)}</text>
  </svg>

  <ul class="legend">
    {#each slices as s (s.key)}
      <li>
        <button type="button" class:on={selected.includes(s.key)} class:off={selected.length > 0 && !selected.includes(s.key)} onclick={() => ontoggle?.(s.key)} disabled={!ontoggle}>
          <i style:background={s.color}></i>
          <span class="nm">{s.label}</span>
          <span class="pc num">{total > 0 ? Math.round((s.value / total) * 100) : 0}%</span>
          <b class="num">{fmt(s.value)}</b>
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  .donut-wrap { display: grid; gap: 14px; justify-items: center; }
  @media (min-width: 640px) { .donut-wrap { grid-template-columns: auto minmax(0, 1fr); justify-items: stretch; align-items: center; } svg { justify-self: center; } }
  svg { flex: none; }
  .track { fill: none; stroke: var(--field); stroke-width: 22; }
  .arc { transition: opacity 0.15s; }
  .arc.dim { opacity: 0.25; }
  .cap { font-size: 12px; fill: var(--muted); }
  .tot { font-size: 17px; font-weight: 800; fill: var(--ink); font-family: var(--font-display); }
  .legend { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; width: 100%; }
  .legend button {
    width: 100%; display: grid; grid-template-columns: 12px minmax(0, 1fr) auto auto; align-items: center; gap: 10px;
    min-height: 40px; padding: 4px 8px; border: 0; border-radius: 10px; background: none; color: var(--ink); text-align: left; font-size: 14.5px;
  }
  .legend button:not(:disabled):hover { background: var(--field); }
  .legend button.on { background: var(--cobalt-soft); }
  .legend button.off { opacity: 0.5; }
  i { width: 12px; height: 12px; border-radius: 4px; }
  .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pc { color: var(--muted); font-size: 13px; }
</style>
