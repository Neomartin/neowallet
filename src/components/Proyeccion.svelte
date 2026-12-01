<script lang="ts">
  import StackedChart from './StackedChart.svelte';
  import Legend from './Legend.svelte';
  import AreaChart from './AreaChart.svelte';
  import Icon from './Icon.svelte';
  import { endingPlans, installmentsInMonth, projection } from '../lib/calc';
  import { addMonths, currentYM, monthName, monthShort } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { toARS } from '../lib/rates';
  import { SERIES } from '../lib/series';
  import { wallet } from '../lib/store.svelte';

  const now = currentYM();
  let months = $state(12);
  let fromOffset = $state(0);
  let selected = $state<string | null>(null);

  const from = $derived(addMonths(now, fromOffset));
  const data = $derived(projection(wallet.state, from, months));
  /** Mes anterior al primero de la tabla, para poder comparar también la primera fila. */
  const before = $derived(projection(wallet.state, addMonths(from, -1), 1)[0]);
  type Dl = { up: boolean; good: boolean; txt: string };
  /** Variación contra el mes anterior. goodUp: subir es bueno (ingresos, balance); en gastos y cuotas es al revés. */
  function delta(cur: number, prev: number | undefined, goodUp: boolean): Dl | null {
    if (prev === undefined || prev === cur || prev === 0) return null;
    const pct = ((cur - prev) / Math.abs(prev)) * 100;
    const a = Math.abs(pct);
    const txt = a < 1 ? '<1%' : (a < 10 ? a.toFixed(1).replace('.', ',') : Math.round(a)) + '%';
    return { up: pct > 0, good: (pct > 0) === goodUp, txt };
  }
  const rows = $derived(
    data.map((d, i) => {
      const p = i === 0 ? before : data[i - 1];
      return {
        d,
        inc: delta(d.income, p?.income, true),
        exp: delta(d.expenses, p?.expenses, false),
        cuo: delta(d.cuotas + d.loans, p ? p.cuotas + p.loans : undefined, false),
        bal: delta(d.balance, p?.balance, true),
      };
    }),
  );
  const sel = $derived(data.find((d) => d.ym === selected) ?? null);
  const selEntries = $derived(
    sel
      ? installmentsInMonth(wallet.state.plans, sel.ym, wallet.state.rates)
      : [],
  );

  const first = $derived(data[0]);
  const last = $derived(data.at(-1));
  const peak = $derived(data.reduce((a, b) => (b.cuotas + b.loans > a.cuotas + a.loans ? b : a), data[0]));
  const ending = $derived(endingPlans(wallet.state.plans, from, months));

  /** Cada fin de plan baja los gastos del mes siguiente. */
  const drops = $derived(
    ending.map((e) => ({
      month: addMonths(e.last, 1),
      plan: e.plan,
      amount: toARS(e.plan.installmentAmount, e.plan.currency, e.plan.fx, wallet.state.rates),
    })),
  );

  const headline = $derived.by(() => {
    if (!first || !last) return '';
    const top = peak.cuotas + peak.loans;
    const b = last.cuotas + last.loans;
    if (top === 0) return 'No tenés cuotas ni préstamos en este período.';
    if (b < top) return `Tus cuotas llegan a ${fmt(top)} por mes en ${monthName(peak.ym)} y bajan a ${fmt(b)} en ${monthName(last.ym)}.`;
    return `Pagás ${fmt(top)} por mes en cuotas y préstamos hasta ${monthName(last.ym)} o más.`;
  });
</script>

<div class="top">
  <div>
    <h1>Proyección</h1>
    <p class="muted lead">{headline}</p>
  </div>
  <div class="controls">
    <div class="seg" role="group" aria-label="Período">
      {#each [6, 12, 24] as m}
        <button aria-pressed={months === m} onclick={() => (months = m)}>{m} meses</button>
      {/each}
    </div>
    <div class="seg" role="group" aria-label="Desde">
      <button aria-pressed={fromOffset === -3} onclick={() => (fromOffset = -3)}>Desde 3 meses atrás</button>
      <button aria-pressed={fromOffset === 0} onclick={() => (fromOffset = 0)}>Desde hoy</button>
    </div>
  </div>
</div>

{#snippet dl(x: Dl | null)}
  {#if x}
    <span class="dl" class:good={x.good} class:bad={!x.good} title={x.up ? 'Sube' : 'Baja'}><Icon name={x.up ? 'up' : 'down'} size={11} />{x.txt}</span>
  {/if}
{/snippet}

<section class="card chart">
  <Legend />
  <StackedChart {data} height={340} bind:selected current={now} />

  <div class="detail">
    {#if sel}
      <div class="d-head">
        <h2>{monthName(sel.ym)}</h2>
        <p class="num" class:neg={sel.balance < 0}>Balance {fmt(sel.balance)}</p>
      </div>
      <dl class="break">
        <div><dt>Ingresos</dt><dd class="num inc">{fmt(sel.income)}</dd></div>
        {#if sel.invest > 0}<div><dt><span class="dot" style:background="var(--s-invest)"></span>Inversión</dt><dd class="num">{fmt(sel.invest)}</dd></div>{/if}
        {#if sel.paid > 0}<div><dt><span class="dot" style:background="var(--s-paid)"></span>Pagado</dt><dd class="num">{fmt(sel.paid)}</dd></div>{/if}
        {#each SERIES as s (s.key)}
          <div><dt><span class="dot" style:background={s.color}></span>{s.label}</dt><dd class="num">{fmt(sel[s.key])}</dd></div>
        {/each}
      </dl>
      {#if selEntries.length}
        <ul class="entries small">
          {#each selEntries as e (e.plan.id)}
            <li>
              <span>{e.plan.description} <span class="muted">· {e.number}/{e.plan.installments}{e.number === e.plan.installments ? ' (última)' : ''}</span></span>
              <span class="num">{fmt(e.amount)}</span>
            </li>
          {/each}
        </ul>
      {/if}
    {:else}
      <p class="muted small">Tocá una barra para ver el detalle del mes. Con el teclado, usá las flechas.</p>
    {/if}
  </div>
</section>

<section class="card areacard">
  <h2>Ingresos y gastos</h2>
  <p class="small muted">Cada línea va por su cuenta, sin sumarse.</p>
  <ul class="akey small">
    <li><span class="sw inc"></span>Ingresos</li>
    <li><span class="sw exp"></span>Gastos</li>
    <li><span class="sw inv"></span>Inversión</li>
  </ul>
  <AreaChart {data} height={260} bind:selected current={now} />
  {#if sel}
    <p class="small readout">
      <b class="cap">{monthName(sel.ym)}</b>: ingresos <b class="num">{fmt(sel.income)}</b>, gastos <b class="num">{fmt(sel.expenses)}</b>{#if sel.invest > 0}, inversión <b class="num">{fmt(sel.invest)}</b>{/if},
      <span class:neg={sel.balance < 0} class:pos={sel.balance >= 0}>{sel.balance >= 0 ? 'te sobran' : 'te faltan'} <b class="num">{fmt(Math.abs(sel.balance))}</b></span>.
    </p>
  {:else}
    <p class="small muted readout">Tocá un mes para comparar.</p>
  {/if}
</section>

<div class="grid">
  <section class="card">
    <h2>Cuándo bajan tus gastos</h2>
    {#if drops.length}
      <ol class="drops">
        {#each drops as d (d.plan.id)}
          <li>
            <span class="when">{monthShort(d.month)}</span>
            <span class="what"><span>Terminás <b>{d.plan.description}</b></span><span class="small muted">{d.plan.type === 'prestamo' ? 'Préstamo' : 'Cuotas'} · última en {monthName(addMonths(d.month, -1))}</span></span>
            <span class="num down">−{fmt(d.amount)}</span>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="muted">Ningún plan termina en este período.</p>
    {/if}
  </section>

  <section class="card">
    <h2>Mes a mes</h2>
    {#if peak && peak.cuotas + peak.loans > 0}
      <p class="small muted">El mes más cargado de cuotas es {monthName(peak.ym)}, con {fmt(peak.cuotas + peak.loans)}.</p>
    {/if}
    <div class="scroll">
      <table>
        <thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Cuotas</th><th>Balance</th></tr></thead>
        <tbody>
          {#each rows as r (r.d.ym)}
            {@const d = r.d}
            <tr class:now={d.ym === now} class:sel={d.ym === selected} onclick={() => (selected = d.ym)}>
              <td>{monthShort(d.ym)}</td>
              <td class="num">{fmt(d.income)}{@render dl(r.inc)}</td>
              <td class="num">{fmt(d.expenses)}{@render dl(r.exp)}</td>
              <td class="num">{fmt(d.cuotas + d.loans)}{@render dl(r.cuo)}</td>
              <td class="num" class:neg={d.balance < 0}>{fmt(d.balance)}{@render dl(r.bal)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="small muted note">Los meses futuros incluyen ingresos y gastos fijos, cuotas y préstamos. Los gastos variables cuentan solo si ya los cargaste. Lo que está en dólares o UVA se pasa a pesos con la cotización de hoy (o la fijada), porque no sabemos cuánto va a valer después.</p>
  </section>
</div>

<style>
  .areacard { margin-top: 16px; }
  .akey { display: flex; gap: 16px; list-style: none; padding: 0; margin: 4px 0 8px; color: var(--muted); }
  .akey li { display: inline-flex; align-items: center; gap: 6px; }
  .sw { width: 14px; height: 4px; border-radius: 2px; }
  .sw.inc { background: var(--s-income); }
  .sw.exp { background: var(--s-cuotas); }
  .sw.inv { background: var(--s-invest); }
  .areacard .readout { margin-top: 10px; }
  .areacard .cap { text-transform: capitalize; }
  .areacard .pos { color: var(--income); font-weight: 600; }
  .top { display: grid; gap: 14px; margin: 8px 0 16px; }
  @media (min-width: 1000px) { .top { grid-template-columns: minmax(0, 1fr) auto; align-items: end; } }
  .lead { margin-top: 6px; font-size: 17px; }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; }
  .controls .seg { flex: 1 1 260px; }
  .controls .seg button { padding: 0 14px; }
  .detail { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); min-height: 64px; }
  .d-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 10px; }
  .d-head h2 { text-transform: capitalize; }
  .d-head p { font-weight: 700; }
  .break { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin: 0; }
  .break div { background: var(--field); border-radius: var(--radius-s); padding: 8px 10px; }
  .break dt { font-size: 12.5px; color: var(--muted); display: flex; align-items: center; gap: 6px; }
  .break dd { margin: 0; font-weight: 700; }
  .entries { list-style: none; padding: 0; margin: 12px 0 0; display: grid; gap: 6px; }
  .entries li { display: flex; justify-content: space-between; gap: 12px; }
  .inc { color: var(--income); }
  .neg { color: var(--negative); }

  .grid { display: grid; gap: 16px; margin-top: 16px; }
  @media (min-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); align-items: start; } }
  .grid h2 { margin-bottom: 12px; }
  .drops { list-style: none; padding: 0; margin: 0; display: grid; }
  .drops li { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 0; }
  .drops li + li { border-top: 1px solid var(--line); }
  .when { font-family: var(--font-display); font-weight: 800; font-size: 16px; text-transform: capitalize; }
  .what { display: grid; }
  .down { color: var(--income); font-weight: 700; }
  .scroll { overflow-x: auto; margin: 0 -4px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 460px; }
  th, td { padding: 9px 8px; text-align: right; border-bottom: 1px solid var(--line); }
  th:first-child, td:first-child { text-align: left; text-transform: capitalize; }
  th { font-weight: 600; color: var(--muted); font-size: 13px; }
  tbody tr { cursor: pointer; }
  tr.now td:first-child { font-weight: 800; }
  tr.sel td { background: var(--cobalt-soft); }
  .note { margin-top: 10px; }
  .dl { display: flex; justify-content: flex-end; align-items: center; gap: 2px; font-family: var(--font-body, inherit); font-size: 11.5px; font-weight: 700; line-height: 1.2; margin-top: 1px; }
  .dl.good { color: var(--income); }
  .dl.bad { color: var(--negative); }
</style>
