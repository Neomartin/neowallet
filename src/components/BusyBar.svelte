<script lang="ts">
  import { busy } from '../lib/busy.svelte';
</script>

<!-- Barra fina arriba de todo mientras haya algo cargando o guardándose. -->
<div class="bar" class:on={busy.active} role="progressbar" aria-hidden={!busy.active} aria-label="Cargando"></div>

<style>
  .bar {
    position: fixed; z-index: 60; top: 0; left: 0; right: 0; height: 3px; pointer-events: none;
    opacity: 0; transition: opacity 0.2s 0.25s; /* no parpadea con tareas instantáneas */
    background: linear-gradient(90deg, transparent, var(--cobalt) 30%, var(--s-cuotas) 60%, var(--s-loans) 80%, transparent);
    background-size: 50% 100%; background-repeat: no-repeat; animation: run 1.1s ease-in-out infinite;
  }
  .bar.on { opacity: 1; }
  @keyframes run { from { background-position: -60% 0; } to { background-position: 160% 0; } }
  @media (prefers-reduced-motion: reduce) { .bar { background-size: 100% 100%; background-position: 0 0; } }
</style>
