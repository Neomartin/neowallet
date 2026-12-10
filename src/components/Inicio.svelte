<script lang="ts">
  import { untrack } from 'svelte';
  import type { Currency, Plan } from '../lib/types';
  import { pay } from '../lib/pay.svelte';
  import Icon from './Icon.svelte';
  import StackedChart from './StackedChart.svelte';
  import Amount from './Amount.svelte';
  import Legend from './Legend.svelte';
  import { installmentsInMonth, movementARS, movementInMonth, projection, summarize } from '../lib/calc';
  import { addMonths, currentYM, dayLabel, monthName } from '../lib/dates';
  import { fmt } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { lenderColor } from '../lib/lenders';
  import { SERIES } from '../lib/series';
  import { wallet } from '../lib/store.svelte';

  const now = currentYM();
  const RANGES = [6, 12, 24] as const;
  let range = $state<(typeof RANGES)[number]>(6);
  /** El carrusel llega al menos a 12 meses, y a más si el gráfico muestra más (para poder seguir la barra que se toca). */
  const MONTHS_AHEAD = $derived(Math.max(12, range));
  const slides = $derived(
    Array.from({ length: MONTHS_AHEAD }, (_, i) => {
      const ym = addMonths(now, i);
      const sm = summarize(wallet.state, ym);
      // Lo invertido, separado en pesos y dólares (los dólares también a su valor en pesos).
      const inv = wallet.state.movements.filter((m) => m.kind === 'investment' && movementInMonth(m, ym));
      const pesos = inv.filter((m) => m.currency !== 'USD').reduce((t, m) => t + m.amount, 0);
      const usd = inv.filter((m) => m.currency === 'USD').reduce((t, m) => t + m.amount, 0);
      const usdARS = inv.filter((m) => m.currency === 'USD').reduce((t, m) => t + movementARS(m, wallet.state.rates), 0);
      return { ym, s: sm, pesos, usd, usdARS, pct: sm.income > 0 ? (sm.expenses / sm.income) * 100 : 0, over: sm.income > 0 && sm.expenses > sm.income };
    }),
  );
  let slide = $state(0);
  let track = $state<HTMLDivElement>();
  /** Mes al que se está yendo por código (p. ej. al tocar una barra). Mientras tanto se ignoran los pasos intermedios del scroll. */
  let target: number | null = null;
  let targetTimer: ReturnType<typeof setTimeout> | undefined;
  function clearTarget() {
    target = null;
    clearTimeout(targetTimer);
  }
  function onScroll() {
    if (!track) return;
    const i = Math.max(0, Math.min(MONTHS_AHEAD - 1, Math.round(track.scrollLeft / track.clientWidth)));
    if (target !== null) {
      if (i !== target) return;
      clearTarget();
    }
    slide = i;
  }
  function goSlide(i: number, opts: { fromCode?: boolean } = {}) {
    const n = Math.max(0, Math.min(MONTHS_AHEAD - 1, i));
    if (!track) return;
    const left = n * track.clientWidth;
    if (opts.fromCode) {
      // Saltos largos sin animar para no pasar por todos los meses del medio.
      const far = Math.abs(n - slide) > 3;
      target = n;
      clearTimeout(targetTimer);
      targetTimer = setTimeout(clearTarget, 1500);
      track.scrollTo({ left, behavior: far ? 'auto' : 'smooth' });
    } else {
      track.scrollTo({ left, behavior: 'smooth' });
    }
  }
  const next = $derived(projection(wallet.state, now, range));
  /** Un decimal cuando el exceso es chico (p. ej. 100,5%) para que no se redondee a 100. */
  const pctTxt = (n: number) => (n < 1 || Math.round(n) === 100 ? n.toFixed(1).replace('.', ',') : String(Math.round(n)));
  let showFigures = $state(false);
  let selected = $state<string | null>(null);

  // Al pasar de mes en la tarjeta principal, las listas de abajo siguen ese mes (igual que al tocar una barra del gráfico).
  $effect(() => {
    const i = slide;
    untrack(() => {
      selected = i === 0 ? null : (slides[i]?.ym ?? null);
      expanded = false;
    });
  });

  // Al tocar una barra del gráfico, la tarjeta principal se mueve a ese mes (y al deseleccionar, vuelve al mes actual).
  $effect(() => {
    const sel = selected;
    untrack(() => {
      const i = sel === null ? 0 : slides.findIndex((s) => s.ym === sel);
      if (i >= 0 && i !== slide) goSlide(i, { fromCode: true });
    });
  });

  /** Qué tipos de gasto se ven abajo. Vacío = todos. No cambia el gráfico. */
  let only = $state<string[]>([]);
  const LIMIT = 5;
  const month = $derived(selected ?? now);

  type Item = { id: string; kind: string; grp: 'expense' | 'income' | 'invest'; title: string; sub: string; ars: number; amount: number; currency?: Currency; fx?: number; mov?: string; plan?: string; planObj?: Plan; paid?: boolean; lender?: string };
  const items = $derived.by<Item[]>(() => {
    const out: Item[] = [];
    for (const m of wallet.state.movements) {
      if (!movementInMonth(m, month)) continue;
      if (m.kind !== 'expense') {
        out.push({
          id: m.id, kind: m.kind === 'income' ? 'income' : 'invest', grp: m.kind === 'income' ? 'income' : 'invest',
          title: m.description || m.category,
          sub: m.category + (m.recurring ? ' · todos los meses' : ' · ' + dayLabel(m.date)),
          ars: movementARS(m, wallet.state.rates), amount: m.amount, currency: m.currency, fx: m.fx, mov: m.id,
        });
        continue;
      }
      out.push({
        id: m.id, kind: m.recurring ? 'fixed' : 'variable', grp: 'expense', title: m.description || m.category,
        sub: m.category + (m.card ? ' · ' + m.card : '') + (m.recurring ? ' · todos los meses' : ' · ' + dayLabel(m.date)),
        ars: movementARS(m, wallet.state.rates), amount: m.amount, currency: m.currency, fx: m.fx, mov: m.id,
      });
    }
    for (const e of installmentsInMonth(wallet.state.plans, month, wallet.state.rates)) {
      out.push({
        id: e.plan.id, kind: e.plan.type === 'prestamo' ? 'loans' : 'cuotas', grp: 'expense', title: e.plan.description || 'Cuota',
        sub: (e.plan.type === 'prestamo' ? 'Préstamo' : e.plan.category) + (e.plan.card ? ' · ' + e.plan.card : '') + ` · cuota ${e.number} de ${e.plan.installments}`,
        ars: e.amount, amount: e.original, currency: e.plan.currency, fx: e.plan.fx, plan: e.plan.id, planObj: e.plan, paid: pay.isPaid(e.plan, month),
        lender: e.plan.type === 'prestamo' ? e.plan.lender : undefined,
      });
    }
    return out.sort((a, b) => b.ars - a.ars).sort((a, b) => Number(!!a.paid) - Number(!!b.paid));
  });
  /** Sin selección se ven los gastos; al tocar Ingresos o Inversión se listan esos movimientos. */
  const filtered = $derived(only.length ? items.filter((i) => only.includes(i.kind) || (i.paid && only.includes('paid'))) : items.filter((i) => i.grp === 'expense'));
  const GRP = { expense: 'Gastos', income: 'Ingresos', invest: 'Inversión' } as const;
  const groups = $derived(
    (['expense', 'income', 'invest'] as const)
      .map((g) => ({ g, label: GRP[g], total: filtered.filter((i) => i.grp === g).reduce((t, i) => t + i.ars, 0), n: filtered.filter((i) => i.grp === g).length }))
      .filter((x) => x.n > 0),
  );
  const heading = $derived(groups.length === 1 && groups[0].g !== 'expense' ? (groups[0].g === 'income' ? 'Ingresos' : 'Inversiones') : groups.length > 1 && groups.some((x) => x.g !== 'expense') ? 'Movimientos' : 'Gastos');
  let expanded = $state(false);
  const shown = $derived(expanded ? filtered : filtered.slice(0, LIMIT));
  const hiddenCount = $derived(Math.max(0, filtered.length - LIMIT));
  const filteredTotal = $derived(filtered.reduce((t, i) => t + i.ars, 0));
  const colorOf = (k: string) => (k === 'income' ? 'var(--s-income)' : k === 'invest' ? 'var(--s-invest)' : SERIES.find((x) => x.key === k)?.color ?? 'var(--ink)');
  const recent = $derived(
    wallet.state.movements
      .filter((m) => !m.recurring && movementInMonth(m, month))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5),
  );
  const sel = $derived(next.find((m) => m.ym === selected) ?? null);
  // Sobre la banda azul, los fijos van en blanco para que se vean.
  const heroColor = { fixed: '#ffffff', variable: 'rgba(255,255,255,.55)', loans: 'var(--s-loans)', cuotas: 'var(--s-cuotas)' };
</script>

<div class="herowrap">
<span class="ring" aria-hidden="true"></span>
<section class="hero" aria-roledescription="carrusel" aria-label="Resumen por mes">
  <div class="track" bind:this={track} onscroll={onScroll}>
    {#each slides as sl, i (sl.ym)}
      <div class="slide" role="group" aria-label={monthName(sl.ym)} aria-hidden={i !== slide}>
        <div class="monthrow">
          <p class="month">Gastos de <span class="mname">{monthName(sl.ym)}</span></p>
          <button class="detailbtn" aria-expanded={showFigures} aria-label={showFigures ? 'Ocultar detalle' : 'Ver detalle'} title={showFigures ? 'Ocultar detalle' : 'Ver detalle'} onclick={() => (showFigures = !showFigures)}>
            <Icon name={showFigures ? 'up' : 'down'} size={18} />
          </button>
        </div>
        <h1 class="balance num">{fmt(sl.s.expenses)}</h1>
        <p class="sub">
          {#if sl.s.income > 0}
            {#if sl.over}
              Es el <b class="over">{pctTxt(sl.pct)}%</b> de lo que {i === 0 ? 'entró' : 'entra'} este mes.
            {:else}
              Es el {Math.round(sl.pct)}% de lo que {i === 0 ? 'entró' : 'entra'} este mes.
            {/if}
          {:else if i === 0}
            Cargá tus ingresos para ver cuánto te queda.
          {:else}
            Sin ingresos fijos cargados para este mes.
          {/if}
        </p>
        <div class="meter" aria-hidden="true">
          {#each SERIES as ser}
            {#if sl.s[ser.key] > 0}
              <span style:width={(sl.s[ser.key] / Math.max(sl.s.income, sl.s.expenses, 1)) * 100 + '%'} style:background={heroColor[ser.key]}></span>
            {/if}
          {/each}
        </div>
        {#if showFigures}
        <dl class="figures">
          <div><dt>Ingresos</dt><dd class="num">{fmt(sl.s.income)}</dd></div>
          <div><dt>Cuotas y préstamos</dt><dd class="num">{fmt(sl.s.cuotas + sl.s.loans)}</dd></div>
          <div><dt>Gastos fijos</dt><dd class="num">{fmt(sl.s.fixed)}</dd></div>
          <div><dt>Gastos variables</dt><dd class="num">{fmt(sl.s.variable)}</dd></div>
        </dl>
        {/if}
        <div class="pair">
          <div class="rest" class:pos={sl.s.balance >= 0} class:neg={sl.s.balance < 0}>
            <span>Resto del sueldo</span>
            <b class="num">{sl.s.balance > 0 ? '+' : ''}{fmt(sl.s.balance)}</b>
          </div>
          <div class="inv">
            <span>Invertido</span>
            {#if sl.pesos > 0}<div class="line"><em>Pesos</em><b class="num">{fmt(sl.pesos)}</b></div>{/if}
            {#if sl.usd > 0}
              <div class="line"><em>Dólares</em><b class="num">US$ {sl.usd.toLocaleString('es-AR', { maximumFractionDigits: 2 })}</b></div>
              <small>≈ {fmt(sl.usdARS)} hoy</small>
            {/if}
            {#if sl.pesos <= 0 && sl.usd <= 0}<b class="num">{fmt(0)}</b>{/if}
          </div>
        </div>
      </div>
    {/each}
  </div>
  <div class="hero-nav">
    <button class="hn" aria-label="Mes anterior" disabled={slide === 0} onclick={() => goSlide(slide - 1)}><Icon name="chevL" size={18} /></button>
    {#if MONTHS_AHEAD <= 12}
      <div class="dots" aria-hidden="true">
        {#each slides as sl, i (sl.ym)}<button tabindex="-1" class:on={i === slide} onclick={() => goSlide(i)} aria-label={monthName(sl.ym)}></button>{/each}
      </div>
    {:else}
      <span class="count num" aria-hidden="true">{slide + 1} / {MONTHS_AHEAD}</span>
    {/if}
    <button class="hn" aria-label="Mes siguiente" disabled={slide === MONTHS_AHEAD - 1} onclick={() => goSlide(slide + 1)}><Icon name="chevR" size={18} /></button>
  </div>
</section>
</div>

<div class="grid">
  <section class="card chart-card">
    <div class="head">
      <h2>Próximos {range} meses</h2>
      <button class="btn ghost small" onclick={() => router.go('proyeccion')}>Ver más</button>
    </div>
    <div class="seg range" role="group" aria-label="Cantidad de meses">
      {#each RANGES as r}
        <button aria-pressed={range === r} onclick={() => { range = r; selected = null; }}>{r} meses</button>
      {/each}
    </div>
    <Legend interactive bind:only />
    <StackedChart data={next} height={210} bind:selected current={now} />
    <p class="small muted readout">
      {#if sel}
        <span class="rd-month">{monthName(sel.ym)}</span>
        <span class="rd-list">
          <span class="rd">Gastos totales <b class="num">{fmt(sel.expenses)}</b></span>
          <span class="rd"><i class="ln"></i>Ingresos <b class="num">{fmt(sel.income)}</b></span>
          {#if sel.paid > 0}<span class="rd"><i class="ln paid"></i>Pagado <b class="num">{fmt(sel.paid)}</b></span>{/if}
          {#if sel.invest > 0}<span class="rd"><i class="ln inv"></i>Inversión <b class="num">{fmt(sel.invest)}</b></span>{/if}
        </span>
      {:else}
        Tocá un mes para ver el detalle.
      {/if}
    </p>
  </section>

  <section class="card">
    <div class="head">
      <h2>{heading} de <span class="cap">{monthName(month)}</span></h2>
      <button class="goto" aria-label="Ir a Movimientos" title="Ir a Movimientos" onclick={() => router.go('movimientos')}><Icon name="arrowR" size={20} /></button>
    </div>
    {#if shown.length}
      <p class="small muted sumline">
        {#if groups.length > 1}
          {#each groups as x, k}{k ? ' · ' : ''}{x.label} <b class="num">{fmt(x.total)}</b>{/each}
        {:else}
          {only.length ? 'Seleccionado' : 'Total'}: <b class="num">{fmt(filteredTotal)}</b>
          {#if only.length}· {filtered.length} {filtered.length === 1 ? 'movimiento' : 'movimientos'}{/if}
        {/if}
      </p>
      <ul class="spend">
        {#each shown as i (i.kind + i.id)}
          <li style:--c={colorOf(i.kind)} class:paid={i.paid}>
            <button class="srow" onclick={() => router.go(i.plan ? 'cuotas' : 'nuevo', i.mov ? { mov: i.mov, from: 'inicio' } : {})}>
              <span class="r-main">
                <span class="ttl"><b>{i.title}</b>{#if i.lender}<span class="lender" style:--lc={lenderColor(i.lender)}>{i.lender}</span>{/if}</span>
                <span class="small muted">{i.sub}{i.paid ? ' · pagada' : ''}</span>
              </span>
              <Amount amount={i.amount} currency={i.currency} fx={i.fx} sign={i.grp === 'income' ? '+' : i.grp === 'invest' ? '' : '−'} income={i.grp === 'income'} />
            </button>
            {#if i.planObj}
              <button class="paybtn" class:on={i.paid} aria-pressed={i.paid} aria-label={i.paid ? 'Quitar la marca de pagada' : 'Pagar esta cuota'} onclick={() => pay.request(i.planObj!, month)}>
                <Icon name="check" size={16} /><span>{i.paid ? 'Pagada' : 'Pagar'}</span>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      {#if hiddenCount || expanded}
        <button class="btn ghost small more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
          {expanded ? 'Ver menos' : `Ver ${hiddenCount} más`} <Icon name={expanded ? 'up' : 'down'} size={16} />
        </button>
      {/if}
    {:else}
      <div class="empty">
        <p>{only.length ? 'No hay movimientos de ese tipo en este mes.' : 'No hay gastos cargados en este mes.'}</p>
        <button class="btn small" onclick={() => router.go('nuevo')}>Cargar gasto</button>
      </div>
    {/if}
  </section>

  <section class="card recent">
    <div class="head">
      <h2>{month === now ? 'Últimos movimientos' : 'Movimientos de'} {#if month !== now}<span class="cap">{monthName(month)}</span>{/if}</h2>
      <button class="btn ghost small" onclick={() => router.go('movimientos')}>Ver todos</button>
    </div>
    {#if recent.length}
      <ul class="rows">
        {#each recent as m (m.id)}
          <li>
            <div class="row">
              <span class="r-main"><b>{m.description || m.category}</b><span class="small muted">{m.category}{m.card ? ' · ' + m.card : ''} · {dayLabel(m.date)}</span></span>
              <Amount amount={m.amount} currency={m.currency} fx={m.fx} sign={m.kind === 'income' ? '+' : m.kind === 'investment' ? '' : '−'} income={m.kind === 'income'} />
              <button class="edit" aria-label={'Editar ' + (m.description || m.category)} title="Editar" onclick={() => router.go('nuevo', { mov: m.id, from: 'inicio' })}>
                <Icon name="edit" size={16} />
              </button>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty">
        <p>{month === now ? 'Todavía no cargaste gastos ni ingresos este mes.' : 'No hay movimientos cargados en ' + monthName(month) + '.'}</p>
        <button class="btn small" onclick={() => router.go('nuevo')}>Cargar movimiento</button>
      </div>
    {/if}
  </section>
</div>

<style>
  /* Borde fino que gira: azul parecido al de la tarjeta y un destello blanco, con un leve resplandor. */
  @property --a { syntax: '<angle>'; initial-value: 0deg; inherits: false; }
  .herowrap { position: relative; border-radius: 30px; }
  .ring {
    position: absolute; inset: -2px; border-radius: 30px; pointer-events: none;
    /* en oscuro: verde y magenta en lugar de los azules */
    background: conic-gradient(from var(--a),
      light-dark(#3f5cf2, #1cff19) 0deg, light-dark(#6f89ff, #1cff19) 70deg, light-dark(#ffffff, #dedede) 150deg,
      light-dark(#8fa4ff, #fc43ff) 205deg, light-dark(#3f5cf2, #1cff19) 290deg, light-dark(#3f5cf2, #1cff19) 360deg);
    animation: spin 6s linear infinite;
  }
  @keyframes spin { to { --a: 360deg; } }
  @media (prefers-reduced-motion: reduce) { .ring { animation: none; } }
  .herowrap > .hero { position: relative; z-index: 1; }
  .hero {
    background: var(--hero); color: light-dark(#fff, #dedede); border-radius: 28px;
    display: grid; gap: 8px; position: relative; overflow: hidden;
  }
  .hero { padding: 0 0 12px; }
  .track { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-x: contain; }
  .track::-webkit-scrollbar { display: none; }
  .slide { flex: 0 0 100%; scroll-snap-align: start; display: grid; gap: 10px; padding: clamp(16px, 4vw, 28px) clamp(16px, 4vw, 28px) 2px; box-sizing: border-box; }
  .hero-nav { display: flex; align-items: center; justify-content: center; gap: 10px; position: relative; z-index: 1; }
  .hn { width: 32px; height: 32px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, 0.16); color: #fff; display: grid; place-items: center; }
  .hn:disabled { opacity: 0.3; }
  .dots { display: flex; gap: 6px; align-items: center; }
  .dots button { width: 7px; height: 7px; padding: 0; border: 0; border-radius: 50%; background: rgba(255, 255, 255, 0.35); }
  .dots button.on { width: 20px; border-radius: 4px; background: #fff; }
  .count { min-width: 56px; text-align: center; font-size: 12.5px; font-weight: 700; opacity: 0.85; }
  .month { font-weight: 600; opacity: 0.85; }
  .mname { text-transform: capitalize; }
  .balance { font-size: clamp(36px, 8.5vw, 58px); font-weight: 800; letter-spacing: -0.03em; margin: 0; color: #fff; }
  .sub { opacity: 0.85; max-width: 46ch; }
  .meter { display: flex; height: 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.18); overflow: hidden; gap: 2px; }
  .meter span { display: block; height: 100%; }
  .monthrow { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: -4px 0; }
  .over { color: light-dark(#ff8a9c, #fc43ff); background: light-dark(rgba(120, 10, 40, 0.55), rgba(252, 67, 255, 0.12)); padding: 1px 7px; border-radius: 7px; font-weight: 800; }
  .detailbtn { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: none; border: 0; color: #fff; opacity: 0.6; margin-right: -4px; }
  .detailbtn:hover, .detailbtn:focus-visible { opacity: 1; background: rgba(255, 255, 255, 0.14); }
  .figures { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 0; }
  .figures div { background: rgba(255, 255, 255, 0.1); border-radius: 14px; padding: 8px 12px; }
  .figures dt { font-size: 12px; opacity: 0.85; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .figures dd { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .figures div { min-width: 0; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .pair > div { min-width: 0; display: grid; gap: 4px; align-content: center; padding: 10px 12px; border-radius: 16px; background: rgba(255, 255, 255, 0.12); font-size: 13px; font-weight: 600; }
  .pair b { font-family: var(--font-display); font-size: clamp(16px, 4.2vw, 20px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pair small { opacity: 0.8; font-weight: 500; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .inv b { color: #ffd84d; }
  .pair > .inv { gap: 4px; padding: 10px 6px; }
  .inv > span, .inv > small { padding-inline: 6px; }
  .inv .line { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; padding: 2px 10px; border-radius: 10px; background: rgba(255, 255, 255, 0.14); }
  .inv em { font-style: normal; font-weight: 500; opacity: 0.85; font-size: 12px; }
  .inv .line b { font-size: clamp(14px, 3.8vw, 17px); }
  .rest b { justify-self: start; padding: 5px 10px; border-radius: 10px; background: rgba(255, 255, 255, 0.14); }
  .rest.pos b { color: light-dark(#4df0a0, #1cff19); background: light-dark(rgba(2, 70, 44, 0.6), rgba(28, 255, 25, 0.1)); }
  .rest.neg b { color: light-dark(#ff8a9c, #fc43ff); background: light-dark(rgba(120, 10, 40, 0.55), rgba(252, 67, 255, 0.12)); }
  .figures dd { margin: 0; font-family: var(--font-display); font-weight: 700; font-size: clamp(15px, 3.4vw, 20px); }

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
  .rd i.ln.inv { background: var(--s-invest); }
  .rd i.ln.paid { background: var(--s-paid); }
  .rd b { color: var(--ink); }
  .cap { text-transform: capitalize; }
  .range { margin-bottom: 12px; }
  .range button { min-height: 36px; font-size: 14px; }
  .sumline { margin: -4px 0 8px; }
  .spend { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .spend li { border-radius: var(--radius-m); background: var(--field); border-left: 5px solid var(--c); display: flex; align-items: center; padding-right: 10px; }
  .spend li .srow { flex: 1; min-width: 0; width: auto; }
  .spend li.paid .srow { opacity: 0.5; }
  .spend li.paid b { text-decoration: line-through; text-decoration-thickness: 1px; }
  .paybtn {
    flex: none; display: inline-flex; align-items: center; gap: 5px; height: 36px; padding: 0 12px; border-radius: 999px;
    border: 1.5px solid var(--cobalt); background: none; color: var(--cobalt); font-size: 13px; font-weight: 700;
  }
  @media (max-width: 600px) {
    .paybtn { width: 36px; padding: 0; justify-content: center; }
    .paybtn span { display: none; }
  }
  .paybtn.on { border-color: var(--income); color: var(--income); background: color-mix(in srgb, var(--income) 14%, transparent); }
  .srow {
    width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 12px 14px; background: none; border: 0; text-align: left; border-radius: var(--radius-m);
  }
  .goto { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 14px; background: var(--cobalt); color: var(--on-cobalt); box-shadow: 0 8px 18px -10px var(--cobalt); }
  .more { margin-top: 10px; width: 100%; }
  .rows { list-style: none; margin: 0; padding: 0; }
  .rows li + li { border-top: 1px solid var(--line); }
  .row {
    width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 10px 0 10px 4px;
  }
  .r-main { display: grid; flex: 1; min-width: 0; }
  .ttl { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; }
  /* Entidad del préstamo: una etiqueta mínima junto al título, con el color de la marca. */
  .lender {
    flex: none; padding: 0 6px; border-radius: 999px; font-size: 10px; font-weight: 700; line-height: 1.55; letter-spacing: 0.01em;
    color: color-mix(in srgb, var(--lc) 72%, var(--ink)); background: color-mix(in srgb, var(--lc) 14%, transparent);
    border: 1px solid color-mix(in srgb, var(--lc) 35%, transparent); white-space: nowrap;
  }
  .edit {
    flex: none; width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%;
    background: var(--field); color: var(--muted);
  }
  .edit:hover { color: var(--cobalt); }
</style>
