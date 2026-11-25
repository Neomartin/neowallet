<script lang="ts">
  import { toARS } from '../lib/rates';
  import { fmt, fmtCur } from '../lib/format';
  import { wallet } from '../lib/store.svelte';
  import type { Currency } from '../lib/types';

  let { amount, currency, fx, sign = '', income = false }: {
    amount: number;
    currency?: Currency;
    fx?: number;
    sign?: string;
    income?: boolean;
  } = $props();

  const foreign = $derived(!!currency && currency !== 'ARS');
  const ars = $derived(toARS(amount, currency, fx, wallet.state.rates));
</script>

<span class="amount" class:inc={income}>
  <span class="num main">{sign}{fmtCur(amount, currency)}</span>
  {#if foreign}
    <span class="num eq">{ars > 0 ? `≈ ${fmt(ars)}` : 'sin cotización'}{fx ? ' (fija)' : ''}</span>
  {/if}
</span>

<style>
  .amount { display: inline-grid; justify-items: end; text-align: right; }
  .main { font-weight: 700; }
  .inc .main { color: var(--income); }
  .eq { font-size: 12.5px; color: var(--muted); font-weight: 500; }
</style>
