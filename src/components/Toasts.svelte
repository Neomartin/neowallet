<script lang="ts">
  import { toasts } from '../lib/toast.svelte';
</script>

<div class="toasts" aria-live="polite">
  {#each toasts.items as t (t.id)}
    <div class="toast">
      <span>{t.text}</span>
      {#if t.action}
        <button onclick={() => { t.action!.run(); toasts.dismiss(t.id); }}>{t.action.label}</button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed; z-index: 50; left: 50%; transform: translateX(-50%);
    bottom: calc(var(--nav-h) + 16px + env(safe-area-inset-bottom));
    display: grid; gap: 8px; width: min(440px, calc(100vw - 32px));
  }
  @media (min-width: 900px) { .toasts { bottom: 24px; } }
  .toast {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 12px 12px 12px 18px; border-radius: 16px; background: #141a33; color: #fff;
    box-shadow: 0 12px 30px -12px rgba(0, 0, 0, 0.5); animation: pop 0.2s ease-out;
  }
  .toast button {
    border: 0; background: rgba(255, 255, 255, 0.14); color: #fff; font-weight: 700;
    min-height: 38px; padding: 0 14px; border-radius: 999px;
  }
  @keyframes pop { from { opacity: 0; transform: translateY(8px); } }
</style>
