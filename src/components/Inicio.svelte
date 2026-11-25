<script lang="ts">
  import Icon from './Icon.svelte';
  import StackedChart from './StackedChart.svelte';
  import PlanCard from './PlanCard.svelte';
  import Amount from './Amount.svelte';
  import RatesBar from './RatesBar.svelte';
  import Legend from './Legend.svelte';
  import { chartFilter } from '../lib/chartFilter.svelte';
  import { endingPlans, movementInMonth, planProgress, projection, summarize } from '../lib/calc';
  import { currentYM, dayLabel, monthName, monthOnly } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { SERIES } from '../lib/series';
  import { wallet } from '../lib/store.svelte';

  const now = currentYM();
  const s = $derived(summarize(wallet.state, now));
  const next = $derived(projection(wallet.state, now, 6));
  let selected = $state<string | null>(null);

  const activePlans = $derived(
    wallet.state.plans
      .filter((p) => !planProgress(p, now).finished)
      .sort((a, b) => planProgress(a, now).remainingCount - planProgress(b, now).remainingCount),
  );
  const ending = $derived(endingPlans(wallet.state.plans, now, 6));
  const recent = $derived(
    wallet.state.movements
      .filter((m) => !m.recurring && movementInMonth(m, now))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5),
  );
  const spentPct = $derived(s.income > 0 ? Math.min(100, Math.round((s.expenses / s.income) * 100)) : 0);
  const sel = $derived(next.find((m) => m.ym === selected) ?? null);
  const installmentsShare = $derived(s.cuotas + s.loans);
  // Sobre la banda azul, los fijos van en blanco para que se vean.
  const heroColor = { fixed: '#ffffff', variable: 'rgba(255,255,255,.55)', loans: 'var(--s-loans)', cuotas: 'var(--s-cuotas)' };
</script>

<section class="hero">
  <div class="hero-top">
    <p class="month">{monthName(now)}</p>
    <h1 class="balance num" class:neg={s.balance < 0}>{fmt(s.balance)}</h1>
    <p class="sub">
      {#if s.income > 0}
        Te queda este mes después de gastar el {spentPct}% de lo que entró.
      {:else}
        Cargá tus ingresos para ver cuánto te queda.
      {/if}
    </p>
  </div>

  <div class="meter" aria-hidden="true">
    {#each SERIES as ser}
      {#if s[ser.key] > 0}
        <span style:width={(s[ser.key] / Math.max(s.income, s.expenses, 1)) * 100 + '%'} style:background={heroColor[ser.key]}></span>
      {/if}
    {/each}
  </div>

  <dl class="figures">
    <div><dt>Ingresos</dt><dd class="num">{fmt(s.income)}</dd></div>
    <div><dt>Gastos</dt><dd class="num">{fmt(s.expenses)}</dd></div>
    <div><dt>Cuotas y préstamos</dt><dd class="num">{fmt(installmentsShare)}</dd></div>
  </dl>
</section>

<div class="ratesline"><RatesBar /></div>

<div class="grid">
  <section class="card chart-card">
    <div class="head">
      <h2>Próximos 6 meses</h2>
      <button class="btn ghost small" onclick={() => router.go('proyeccion')}>Ver más</button>
    </div>
    <Legend />
    <StackedChart data={next} height={210} bind:selected current={now} />
    <p class="small muted readout">
      {#if sel}
        <span class="rd-month">{monthName(sel.ym)}</span>
        <span class="rd-list">
          {#each SERIES.filter((x) => chartFilter.shown(x.key)) as x (x.key)}
            <span class="rd"><i style:background={x.color}></i>{x.label} <b class="num">{fmt(sel[x.key])}</b></span>
          {/each}
          {#if chartFilter.shown('income')}<span class="rd"><i class="ln"></i>Ingresos <b class="num">{fmt(sel.income)}</b></span>{/if}
        </span>
        {#if SERIES.some((x) => !chartFilter.shown(x.key))}
          <span class="rd-total">Total de lo que ves: <b class="num">{fmt(SERIES.filter((x) => chartFilter.shown(x.key)).reduce((t, x) => t + sel[x.key], 0))}</b></span>
        {/if}
      {:else}
        Tocá un mes para ver el detalle.
      {/if}
    </p>
  </section>

  <section class="card">
    <div class="head">
      <h2>Cuotas activas</h2>
      <button class="btn ghost small" onclick={() => router.go('cuotas')}>Ver todas</button>
    </div>
    {#if activePlans.length}
      <div class="plans">
        {#each activePlans.slice(0, 3) as p (p.id)}
          <PlanCard plan={p} compact />
        {/each}
      </div>
      {#if ending.length}
        <p class="small ending">
          {#each ending.slice(0, 2) as e, i}
            {i ? ' ' : ''}En {monthOnly(e.last)} pagás la última de <b>{e.plan.description}</b>.
          {/each}
        </p>
      {/if}
    {:else}
      <div class="empty">
        <p>No tenés cuotas ni préstamos cargados.</p>
        <button class="btn small" onclick={() => router.go('nuevo', { type: 'cuotas' })}>Cargar una compra en cuotas</button>
      </div>
    {/if}
  </section>

  <section class="card recent">
    <div class="head">
      <h2>Últimos movimientos</h2>
      <button class="btn ghost small" onclick={() => router.go('movimientos')}>Ver todos</button>
    </div>
    {#if recent.length}
      <ul class="rows">
        {#each recent as m (m.id)}
          <li>
            <div class="row">
              <span class="r-main"><b>{m.description || m.category}</b><span class="small muted">{m.category} · {dayLabel(m.date)}</span></span>
              <Amount amount={m.amount} currency={m.currency} fx={m.fx} sign={m.kind === 'income' ? '+' : '−'} income={m.kind === 'income'} />
              <button class="edit" aria-label={'Editar ' + (m.description || m.category)} title="Editar" onclick={() => router.go('nuevo', { mov: m.id, from: 'inicio' })}>
                <Icon name="edit" size={16} />
              </button>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty">
        <p>Todavía no cargaste gastos ni ingresos este mes.</p>
        <button class="btn small" onclick={() => router.go('nuevo')}>Cargar movimiento</button>
      </div>
    {/if}
  </section>
</div>

<style>
  .hero {
    background: var(--cobalt); color: #fff; border-radius: 28px; padding: clamp(20px, 4vw, 32px);
    display: grid; gap: 18px; position: relative; overflow: hidden;
  }
  .hero::after {
    content: ''; position: absolute; right: -60px; top: -80px; width: 260px; height: 260px; border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 255, 255, 0.16), transparent 70%); pointer-events: none;
  }
  .month { font-weight: 600; opacity: 0.85; text-transform: capitalize; }
  .balance { font-size: clamp(40px, 9vw, 64px); font-weight: 800; letter-spacing: -0.03em; margin: 4px 0 6px; color: #fff; }
  .balance.neg { color: #ffd0da; }
  .sub { opacity: 0.85; max-width: 46ch; }
  .meter { display: flex; height: 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.18); overflow: hidden; gap: 2px; }
  .meter span { display: block; height: 100%; }
  .figures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 0; }
  .figures div { background: rgba(255, 255, 255, 0.1); border-radius: 14px; padding: 10px 12px; }
  .figures dt { font-size: 13px; opacity: 0.85; }
  .figures dd { margin: 0; font-family: var(--font-display); font-weight: 700; font-size: clamp(15px, 3.4vw, 20px); }

  .ratesline { margin-top: 16px; }
  .grid { display: grid; gap: 16px; margin-top: 16px; }
  @media (min-width: 900px) {
    .grid { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); align-items: start; }
    .chart-card { grid-row: span 2; }
  }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
  .readout { margin-top: 10px; min-height: 2.6em; display: grid; gap: 6px; }
  .rd-month { text-transform: capitalize; font-weight: 700; color: var(--ink); }
  .rd-list { display: flex; flex-wrap: wrap; gap: 4px 16px; }
  .rd { display: inline-flex; align-items: center; gap: 6px; }
  .rd i { width: 10px; height: 10px; border-radius: 3px; }
  .rd i.ln { height: 4px; width: 12px; background: var(--s-income); }
  .rd b { color: var(--ink); }
  .rd-total { color: var(--ink); }
  .plans { display: grid; gap: 10px; }
  .ending { margin-top: 12px; }
  .rows { list-style: none; margin: 0; padding: 0; }
  .rows li + li { border-top: 1px solid var(--line); }
  .row {
    width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 10px 0 10px 4px;
  }
  .r-main { display: grid; flex: 1; min-width: 0; }
  .edit {
    flex: none; width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%;
    background: var(--field); color: var(--muted);
  }
  .edit:hover { color: var(--cobalt); }
  @media (max-width: 420px) {
    .figures { grid-template-columns: 1fr 1fr; }
    .figures div:last-child { grid-column: span 2; }
  }
</style>
