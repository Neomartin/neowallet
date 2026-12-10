<script lang="ts">
  import Icon from './Icon.svelte';
  import Amount from './Amount.svelte';
  import Donut from './Donut.svelte';
  import { installmentsInMonth, movementARS, movementInMonth, summarize } from '../lib/calc';
  import { addMonths, currentYM, dayLabel, monthName } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { wallet } from '../lib/store.svelte';
  import { confirmDialog } from '../lib/confirm.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Movement } from '../lib/types';

  let ym = $state(currentYM());
  let filter = $state<'all' | 'expense' | 'income' | 'investment' | 'card'>('all');
  let cats = $state<string[]>([]);
  /** En la vista Tarjetas: '' = todas, o el nombre de una tarjeta. */
  let pay = $state('');
  let query = $state('');

  const q = $derived(query.trim().toLowerCase());
  const isCard = $derived(filter === 'card');
  const kindOk = (m: Movement) => (isCard ? m.kind === 'expense' && !!m.card : filter === 'all' || m.kind === filter);
  const matchPay = (card?: string) => !isCard || (!!card && (!pay || card === pay));
  const matches = (desc: string, cat: string, card?: string) =>
    matchPay(card) && (!cats.length || cats.includes(cat)) && (!q || desc.toLowerCase().includes(q) || cat.toLowerCase().includes(q));

  const inMonth = $derived(wallet.state.movements.filter((m) => movementInMonth(m, ym)));
  const fixed = $derived(
    inMonth
      .filter((m) => m.recurring && kindOk(m) && matches(m.description, m.category, m.card))
      .sort((a, b) => (a.kind === b.kind ? movementARS(b, wallet.state.rates) - movementARS(a, wallet.state.rates) : a.kind === 'income' ? -1 : 1)),
  );
  const cuotas = $derived(
    filter === 'income' || filter === 'investment'
      ? []
      : installmentsInMonth(wallet.state.plans, ym, wallet.state.rates).filter((e) => matches(e.plan.description, e.plan.category, e.plan.card)),
  );
  const byDay = $derived.by(() => {
    const list = inMonth
      .filter((m) => !m.recurring && kindOk(m) && matches(m.description, m.category, m.card))
      .sort((a, b) => b.date.localeCompare(a.date));
    const groups: { date: string; items: Movement[] }[] = [];
    for (const m of list) {
      const g = groups.at(-1);
      if (g && g.date === m.date) g.items.push(m);
      else groups.push({ date: m.date, items: [m] });
    }
    return groups;
  });
  const sum = $derived(summarize(wallet.state, ym));
  /** Cuotas y préstamos del mes (en pesos) y cuánto de eso ya marcaste como pagado. */
  const planTotal = $derived(sum.cuotas + sum.loans);
  const paidPct = $derived(planTotal > 0 ? Math.min(100, Math.round((sum.paid / planTotal) * 100)) : 0);
  const cardsSum = $derived(
    fixed.reduce((t, m) => t + movementARS(m, wallet.state.rates), 0) +
      byDay.reduce((t, g) => t + g.items.reduce((u, m) => u + movementARS(m, wallet.state.rates), 0), 0) +
      cuotas.reduce((t, e) => t + e.amount, 0),
  );
  const cuotasSum = $derived(cuotas.reduce((t, e) => t + e.amount, 0));
  /** Lo que cae este mes en cada tarjeta. */
  const cardTotals = $derived.by(() => {
    const t = new Map<string, number>();
    for (const m of inMonth) if (m.kind === 'expense' && m.card) t.set(m.card, (t.get(m.card) ?? 0) + movementARS(m, wallet.state.rates));
    for (const e of installmentsInMonth(wallet.state.plans, ym, wallet.state.rates)) if (e.plan.card) t.set(e.plan.card, (t.get(e.plan.card) ?? 0) + e.amount);
    return [...t.entries()].sort((a, b) => b[1] - a[1]);
  });
  const limitOf = (name: string) => wallet.state.cards.find((c) => c.name === name)?.limit;
  const payOptions = $derived([...new Set([...wallet.state.cards.map((c) => c.name), ...wallet.state.movements.map((m) => m.card), ...wallet.state.plans.map((p) => p.card)].filter(Boolean) as string[])]);
  const allCats = $derived(
    [...new Set(
      filter === 'expense' || filter === 'card'
        ? wallet.state.categories.expense
        : filter === 'income'
          ? wallet.state.categories.income
          : filter === 'investment'
            ? wallet.state.categories.investment
            : [...wallet.state.categories.expense, ...wallet.state.categories.income, ...wallet.state.categories.investment],
    )],
  );
  // Al cambiar de tipo se descartan las categorías que ya no aplican.
  $effect(() => {
    const keep = cats.filter((c) => allCats.includes(c));
    if (keep.length !== cats.length) cats = keep;
  });
  const toggleCat = (c: string) => (cats = cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c]);
  const PALETTE = ['#2340d8', '#f0476e', '#ff9640', '#14a58b', '#8b5cf6', '#38bdf8', '#e5b400'];
  /** Gastos del mes por categoría (sin aplicar el filtro de categorías, para poder elegirlas desde el gráfico). */
  const spendByCat = $derived.by(() => {
    if (filter === 'income' || filter === 'investment') return [];
    const t = new Map<string, number>();
    const add = (cat: string, v: number) => t.set(cat, (t.get(cat) ?? 0) + v);
    for (const m of inMonth) {
      if (m.kind !== 'expense' || !matchPay(m.card)) continue;
      if (q && !(m.description.toLowerCase().includes(q) || m.category.toLowerCase().includes(q))) continue;
      add(m.category, movementARS(m, wallet.state.rates));
    }
    for (const e of installmentsInMonth(wallet.state.plans, ym, wallet.state.rates)) {
      if (!matchPay(e.plan.card)) continue;
      if (q && !(e.plan.description.toLowerCase().includes(q) || e.plan.category.toLowerCase().includes(q))) continue;
      add(e.plan.category || 'Otros', e.amount);
    }
    const sorted = [...t.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 7).map(([k, v], i) => ({ key: k, label: k, value: v, color: PALETTE[i] }));
    const rest = sorted.slice(7).reduce((u, [, v]) => u + v, 0);
    return rest > 0 ? [...top, { key: '__otras', label: 'Otras', value: rest, color: '#8a93ad' }] : top;
  });
  const sliceToggle = (k: string) => k !== '__otras' && toggleCat(k);
  const nothing = $derived(!fixed.length && !cuotas.length && !byDay.length);
  const usesForeign = $derived(
    wallet.state.movements.some((m) => m.currency) || wallet.state.plans.some((p) => p.currency),
  );

  async function remove(m: Movement) {
    const ok = await confirmDialog.ask({
      title: '¿Borrar este movimiento?', message: `«${m.description || m.category}» se va a borrar. Después podés deshacerlo desde el aviso.`, confirmLabel: 'Borrar', danger: true,
    });
    if (!ok) return;
    const removed = wallet.removeMovement(m.id);
    if (removed) toasts.show('Movimiento borrado', { label: 'Deshacer', run: () => wallet.restoreMovement(removed) });
  }
</script>

<div class="top">
  <h1>Movimientos</h1>
  <div class="month-nav">
    <button class="icon-btn" aria-label="Mes anterior" onclick={() => (ym = addMonths(ym, -1))}><Icon name="chevL" /></button>
    <button class="month" onclick={() => (ym = currentYM())} title="Volver al mes actual">{monthName(ym)}</button>
    <button class="icon-btn" aria-label="Mes siguiente" onclick={() => (ym = addMonths(ym, 1))}><Icon name="chevR" /></button>
  </div>
</div>

{#if isCard}
<dl class="totals two">
  <div><dt>{pay ? pay : 'En tarjetas'}</dt><dd class="num">{fmt(cardsSum)}</dd></div>
  <div><dt>De eso, en cuotas</dt><dd class="num">{fmt(cuotasSum)}</dd></div>
</dl>
{:else if filter === 'investment'}
<dl class="totals two">
  <div><dt>Invertido este mes</dt><dd class="num invc">{fmt(sum.invest)}</dd></div>
  <div><dt>Del ingreso</dt><dd class="num">{sum.income > 0 ? Math.round((sum.invest / sum.income) * 100) + '%' : '—'}</dd></div>
</dl>
{:else}
<!-- Ingresos, Gastos y Balance en una fila; debajo, lo ya pagado a todo el ancho. -->
<dl class="totals">
  <div><dt>Ingresos</dt><dd class="num inc">{fmt(sum.income)}</dd></div>
  <div><dt>Gastos</dt><dd class="num">{fmt(sum.expenses)}</dd></div>
  <div><dt>Balance</dt><dd class="num" class:neg={sum.balance < 0}>{fmt(sum.balance)}</dd></div>
  <div class="paidbox">
    <dt>Pagado</dt>
    <dd class="num paidc">{fmt(sum.paid)}</dd>
    {#if planTotal > 0}
      <span class="bar" role="img" aria-label={`${paidPct}% de las cuotas y préstamos del mes`}><i style:width={paidPct + '%'}></i></span>
      <span class="sub">{sum.paid >= planTotal ? 'Cuotas y préstamos al día' : `Faltan ${fmt(planTotal - sum.paid)} de cuotas y préstamos`}</span>
    {:else}
      <span class="sub">Sin cuotas ni préstamos este mes</span>
    {/if}
  </div>
</dl>
{/if}


<div class="filters">
  <div class="seg" role="group" aria-label="Tipo">
    <button aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>Todos</button>
    <button aria-pressed={filter === 'expense'} onclick={() => (filter = 'expense')}>Gastos</button>
    <button aria-pressed={filter === 'income'} onclick={() => (filter = 'income')}>Ingresos</button>
    <button aria-pressed={filter === 'investment'} onclick={() => (filter = 'investment')}>Inversión</button>
    <button aria-pressed={filter === 'card'} onclick={() => (filter = 'card')}>Tarjetas</button>
  </div>
  <input class="input" type="search" placeholder="Buscar" bind:value={query} aria-label="Buscar" />
</div>

{#if isCard}
  <div class="catbar" role="group" aria-label="Tarjeta">
    <button class="cat" aria-pressed={pay === ''} onclick={() => (pay = '')}><Icon name="card" size={15} /> Todas</button>
    {#each payOptions as c (c)}
      {@const tot = cardTotals.find(([n]) => n === c)?.[1] ?? 0}
      <button class="cat" aria-pressed={pay === c} onclick={() => (pay = pay === c ? '' : c)}>
        {c} <span class="ctot">{fmt(tot)}{#if limitOf(c)} / {fmt(limitOf(c) ?? 0)}{/if}</span>
      </button>
    {/each}
  </div>
{/if}

<div class="catbar" role="group" aria-label="Categorías">
  <button class="cat" aria-pressed={cats.length === 0} onclick={() => (cats = [])}>Todas</button>
  {#each allCats as c (c)}
    <button class="cat" aria-pressed={cats.includes(c)} onclick={() => toggleCat(c)}>{c}</button>
  {/each}
</div>

{#if spendByCat.length}
  <section class="card donutcard">
    <h2>Gastos por categoría</h2>
    <Donut slices={spendByCat} selected={cats} ontoggle={sliceToggle} caption={isCard ? 'En tarjetas' : 'Gastos'} />
  </section>
{/if}

{#if nothing}
  <div class="empty">
    <p>No hay movimientos en {monthName(ym)}{q || cats.length || pay || filter !== 'all' ? ' con esos filtros' : ''}.</p>
    <button class="btn small" onclick={() => router.go('nuevo')}>Cargar movimiento</button>
  </div>
{/if}

{#if fixed.length}
  <section>
    <h2 class="group"><Icon name="repeat" size={18} /> Fijos del mes</h2>
    <ul class="rows card">
      {#each fixed as m (m.id)}
        <li>
          <button class="row" onclick={() => router.go('nuevo', { mov: m.id })}>
            <span class="r-main"><b>{m.description || m.category}</b><span class="small muted">{m.category}{m.card ? ' · ' + m.card : ''} · todos los meses</span></span>
            <Amount amount={m.amount} currency={m.currency} fx={m.fx} sign={m.kind === 'income' ? '+' : m.kind === 'investment' ? '' : '−'} income={m.kind === 'income'} />
          </button>
          <button class="icon-btn" aria-label="Borrar" onclick={() => remove(m)}><Icon name="trash" size={18} /></button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if cuotas.length}
  <section>
    <h2 class="group"><Icon name="card" size={18} /> Cuotas y préstamos</h2>
    <ul class="rows card">
      {#each cuotas as e (e.plan.id)}
        <li>
          <button class="row" onclick={() => router.go('nuevo', { plan: e.plan.id })}>
            <span class="r-main">
              <b>{e.plan.description}</b>
              <span class="small muted">{e.plan.type === 'prestamo' ? 'Préstamo' : e.plan.category}{e.plan.card ? ' · ' + e.plan.card : ''} · cuota {e.number} de {e.plan.installments}</span>
            </span>
            <Amount amount={e.original} currency={e.plan.currency} fx={e.plan.fx} sign="−" />
          </button>
          <span class="tag" style:background={e.plan.type === 'prestamo' ? 'var(--s-loans)' : 'var(--s-cuotas)'}></span>
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#each byDay as g (g.date)}
  <section>
    <h2 class="group day">{dayLabel(g.date)}</h2>
    <ul class="rows card">
      {#each g.items as m (m.id)}
        <li>
          <button class="row" onclick={() => router.go('nuevo', { mov: m.id })}>
            <span class="r-main"><b>{m.description || m.category}</b><span class="small muted">{m.category}{m.card ? ' · ' + m.card : ''}</span></span>
            <Amount amount={m.amount} currency={m.currency} fx={m.fx} sign={m.kind === 'income' ? '+' : m.kind === 'investment' ? '' : '−'} income={m.kind === 'income'} />
          </button>
          <button class="icon-btn" aria-label="Borrar" onclick={() => remove(m)}><Icon name="trash" size={18} /></button>
        </li>
      {/each}
    </ul>
  </section>
{/each}

<style>
  .filters .seg button { font-size: 13px; padding: 0 2px; }
  .donutcard { margin-bottom: 18px; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin: 8px 0 16px; }
  .month-nav { display: flex; align-items: center; gap: 4px; background: var(--field); border-radius: 999px; padding: 2px; }
  .month { border: 0; background: none; font-weight: 700; min-width: 150px; min-height: 44px; text-transform: capitalize; }
  .totals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 0 0 16px; }
  .totals div { padding: 12px 14px; border-radius: var(--radius-m); background: var(--field); }
  .totals dt { font-size: 13px; color: var(--muted); }
  .totals dd { margin: 0; font-family: var(--font-display); font-size: clamp(16px, 3.5vw, 22px); font-weight: 700; white-space: nowrap; }
  @media (max-width: 480px) {
    .totals:not(.two) { gap: 8px; }
    .totals:not(.two) div { padding: 10px; }
    .totals:not(.two) dd { font-size: 14.5px; }
    .totals:not(.two) .paidbox dd { font-size: 18px; }
  }
  .inc { color: var(--income); }
  .neg { color: var(--negative); }
  .filters { display: grid; gap: 10px; margin-bottom: 18px; }
  @media (min-width: 720px) { .filters { grid-template-columns: auto minmax(0, 1fr); align-items: center; } }
  .invc { color: light-dark(#b07d00, #ffd84d); }
  .totals.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .paidc { color: var(--s-paid); }
  .paidbox { display: grid; align-content: start; gap: 2px; grid-column: 1 / -1; }
  .paidbox .bar { display: block; height: 5px; margin-top: 6px; border-radius: 999px; background: color-mix(in srgb, var(--s-paid) 16%, transparent); overflow: hidden; }
  .paidbox .bar i { display: block; height: 100%; border-radius: inherit; background: var(--s-paid); }
  .paidbox .sub { font-size: 12.5px; color: var(--muted); line-height: 1.35; }
  .ctot { font-weight: 500; opacity: 0.8; font-variant-numeric: tabular-nums; }
  .cat { display: inline-flex; align-items: center; gap: 6px; }
  .catbar { display: flex; gap: 8px; margin: 0 -4px 10px; padding: 2px 4px; overflow-x: auto; scrollbar-width: none; }
  .catbar::-webkit-scrollbar { display: none; }
  @media (min-width: 900px) { .catbar { flex-wrap: wrap; overflow: visible; } }
  .cat {
    flex: none; min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1.5px solid var(--line);
    background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 600; white-space: nowrap;
  }
  .cat[aria-pressed='true'] { background: var(--cobalt); border-color: var(--cobalt); color: var(--on-cobalt); }
  section { margin-bottom: 18px; }
  .group { display: flex; align-items: center; gap: 8px; font-size: 15px; color: var(--muted); margin: 0 0 8px 4px; font-family: var(--font-body); font-weight: 700; }
  .group.day { text-transform: capitalize; }
  .rows { list-style: none; margin: 0; padding: 4px 8px; }
  .rows li { display: flex; align-items: center; gap: 4px; }
  .rows li + li { border-top: 1px solid var(--line); }
  .row {
    flex: 1; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 12px 8px; background: none; border: 0; text-align: left; border-radius: 10px;
  }
  .row:hover { background: var(--field); }
  .r-main { display: grid; }
  .tag { width: 6px; height: 28px; border-radius: 3px; margin: 0 19px; flex: none; }
</style>
