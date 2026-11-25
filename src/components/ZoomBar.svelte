<script lang="ts">
  import Icon from './Icon.svelte';
  import type { Zoom } from '../lib/zoom.svelte';

  let { zoom }: { zoom: Zoom } = $props();
</script>

{#if zoom.len > 3}
  <div class="zbar" role="group" aria-label="Zoom del gráfico">
    {#if zoom.zoomed}
      <span class="range small muted">{zoom.count} de {zoom.len} meses</span>
      <button type="button" class="reset" onclick={() => zoom.reset()}>Ver todo</button>
    {/if}
    <button type="button" aria-label="Alejar" disabled={!zoom.zoomed} onclick={() => zoom.zoom(0.7)}><Icon name="zoomOut" size={18} /></button>
    <button type="button" aria-label="Acercar" disabled={zoom.count <= 3} onclick={() => zoom.zoom(1.4)}><Icon name="zoomIn" size={18} /></button>
  </div>
{/if}

<style>
  .zbar { display: flex; justify-content: flex-end; align-items: center; gap: 6px; margin: 0 0 6px; }
  .zbar button:not(.reset) {
    width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%;
    background: var(--field); color: var(--ink);
  }
  .zbar button:disabled { opacity: 0.35; }
  .reset { border: 0; background: none; color: var(--cobalt); font-weight: 700; font-size: 14px; min-height: 36px; padding: 0 8px; }
  .range { margin-right: 2px; }
</style>
