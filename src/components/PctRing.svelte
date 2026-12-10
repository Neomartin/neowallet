<script lang="ts">
  /** Dona con el porcentaje en el centro: verde si pasa de 70 %, amarillo si pasa de 30 %, rojo por debajo. */
  let { pct, size = 60, label = 'Pagado' }: { pct: number; size?: number; label?: string } = $props();

  const R = 25;
  const C = 2 * Math.PI * R;
  const v = $derived(Math.max(0, Math.min(100, pct)));
  const tone = $derived(v > 70 ? '#34d399' : v > 30 ? '#fbbf24' : '#fb7185');
</script>

<svg class="ring" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${label}: ${v}%`}>
  <circle class="disc" cx="32" cy="32" r="31" />
  <circle class="track" cx="32" cy="32" r={R} />
  {#if v > 0}<circle
    class="bar" cx="32" cy="32" r={R} stroke={tone}
    stroke-dasharray={`${(C * v) / 100} ${C}`} transform="rotate(-90 32 32)"
  />{/if}
  <text x="32" y="33" text-anchor="middle" dominant-baseline="central">{v}%</text>
</svg>

<style>
  .ring { flex: none; display: block; }
  .disc { fill: light-dark(#1b2347, #121212); }
  .track { fill: none; stroke: rgb(255 255 255 / 0.14); stroke-width: 6; }
  .bar { fill: none; stroke-width: 6; stroke-linecap: round; transition: stroke-dasharray 0.4s ease; }
  text { fill: #fff; font-family: var(--font-display); font-weight: 800; font-size: 15px; }
</style>
