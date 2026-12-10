<script lang="ts">
  import { onMount } from 'svelte';
  import { confirmDialog } from '../lib/confirm.svelte';

  let cancel = $state<HTMLButtonElement>();
  const req = $derived(confirmDialog.req);

  onMount(() => cancel?.focus());
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') confirmDialog.answer(false);
  }
</script>

<svelte:window onkeydown={onKey} />

{#if req}
  <div class="back" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) confirmDialog.answer(false); }}>
    <div class="sheet" role="alertdialog" aria-modal="true" aria-label={req.title}>
      <h2>{req.title}</h2>
      {#if req.message}<p class="muted">{req.message}</p>{/if}
      <div class="btns">
        <button class="btn ghost" bind:this={cancel} onclick={() => confirmDialog.answer(false)}>Cancelar</button>
        <button class="btn" class:danger={req.danger} class:solid={req.danger} onclick={() => confirmDialog.answer(true)}>{req.confirmLabel ?? 'Aceptar'}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .back { position: fixed; inset: 0; z-index: 70; display: grid; align-items: end; justify-items: center; background: rgb(8 12 30 / 0.55); }
  @media (min-width: 600px) { .back { align-items: center; padding: 24px; } }
  .sheet {
    width: min(420px, 100%); display: grid; gap: 12px; padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
    background: var(--surface); border-radius: 24px 24px 0 0; box-shadow: 0 -10px 40px -10px rgb(0 0 0 / 0.4); animation: up 0.18s ease-out;
  }
  @media (min-width: 600px) { .sheet { border-radius: 24px; } }
  @keyframes up { from { transform: translateY(20px); opacity: 0; } }
  h2 { margin: 0; font-size: 21px; }
  p { margin: 0; }
  .btns { display: flex; gap: 10px; justify-content: flex-end; margin-top: 6px; }
  .btns .btn { flex: 1; }
  .btn.solid { background: var(--negative); color: var(--on-cobalt); box-shadow: none; }
</style>
