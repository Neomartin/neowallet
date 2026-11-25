<script lang="ts">
  import Icon from './Icon.svelte';
  import { amortization, fixedInstallment, frenchInstallment } from '../lib/calc';
  import { addMonths, monthName, monthShort, todayISO, ymOf } from '../lib/dates';
  import { fmt, fmtCents } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { wallet } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';

  type FormType = 'expense' | 'income' | 'cuotas' | 'prestamo';

  const editMov = router.params.mov ? wallet.state.movements.find((m) => m.id === router.params.mov) : undefined;
  const editPlan = router.params.plan ? wallet.state.plans.find((p) => p.id === router.params.plan) : undefined;
  const editing = Boolean(editMov || editPlan);

  const initialType: FormType = editPlan
    ? editPlan.type
    : editMov
      ? editMov.kind
      : (['expense', 'income', 'cuotas', 'prestamo'] as FormType[]).includes(router.params.type as FormType)
        ? (router.params.type as FormType)
        : 'expense';

  let type = $state<FormType>(initialType);
  let description = $state(editMov?.description ?? editPlan?.description ?? '');
  let category = $state(editMov?.category ?? editPlan?.category ?? '');
  let date = $state(editMov?.date ?? editPlan?.date ?? todayISO());
  let note = $state(editMov?.note ?? editPlan?.note ?? '');

  // simple
  let amount = $state<number | null>(editMov?.amount ?? null);
  let recurring = $state(editMov?.recurring ?? false);
  let endMonth = $state(editMov?.endMonth ?? '');

  // cuotas y préstamo
  let mode = $state<'total' | 'cuota'>('total');
  let total = $state<number | null>(editPlan?.type === 'cuotas' ? editPlan.principal : null);
  let principal = $state<number | null>(editPlan?.type === 'prestamo' ? editPlan.principal : null);
  let n = $state<number | null>(editPlan?.installments ?? (initialType === 'prestamo' ? 12 : 6));
  let rate = $state<number | null>(editPlan?.rate ?? null);
  let knowCuota = $state(false);
  let cuotaInput = $state<number | null>(null);
  let firstChoice = $state<'this' | 'next' | 'custom'>(editPlan ? 'custom' : 'next');
  let customFirst = $state(editPlan?.firstMonth ?? addMonths(ymOf(todayISO()), 1));

  // Si al editar la cuota guardada no coincide con la calculada, el valor se cargó a mano.
  if (editPlan) {
    const calc = editPlan.type === 'prestamo'
      ? frenchInstallment(editPlan.principal, editPlan.rate ?? 0, editPlan.installments)
      : fixedInstallment(editPlan.principal, editPlan.installments);
    if (Math.abs(calc - editPlan.installmentAmount) > 0.5) {
      cuotaInput = editPlan.installmentAmount;
      if (editPlan.type === 'prestamo') knowCuota = true;
      else mode = 'cuota';
    }
  }

  const QUICK_N = [3, 6, 9, 12, 18, 24];

  const isPlan = $derived(type === 'cuotas' || type === 'prestamo');
  const cats = $derived(type === 'income' ? wallet.state.categories.income : wallet.state.categories.expense);
  const nInt = $derived(Math.max(0, Math.min(120, Math.round(n ?? 0))));

  const cuotasCuota = $derived(mode === 'total' ? fixedInstallment(total ?? 0, nInt) : (cuotaInput ?? 0));
  const cuotasTotal = $derived(mode === 'total' ? (total ?? 0) : (cuotaInput ?? 0) * nInt);

  const loanCuota = $derived(knowCuota ? (cuotaInput ?? 0) : frenchInstallment(principal ?? 0, rate ?? 0, nInt));
  const loanTotal = $derived(loanCuota * nInt);
  const loanInterest = $derived(Math.max(0, loanTotal - (principal ?? 0)));
  const schedule = $derived(
    type === 'prestamo' && !knowCuota && (principal ?? 0) > 0 && nInt > 0 ? amortization(principal ?? 0, rate ?? 0, nInt) : [],
  );
  let showSchedule = $state(false);

  const firstMonth = $derived(
    firstChoice === 'this' ? ymOf(date) : firstChoice === 'next' ? addMonths(ymOf(date), 1) : customFirst,
  );
  const lastMonth = $derived(nInt > 0 ? addMonths(firstMonth, nInt - 1) : firstMonth);
  const planCuota = $derived(type === 'prestamo' ? loanCuota : cuotasCuota);
  const timeline = $derived(Array.from({ length: Math.min(nInt, 60) }, (_, i) => addMonths(firstMonth, i)));

  const valid = $derived(
    type === 'expense' || type === 'income'
      ? (amount ?? 0) > 0 && !!category
      : nInt >= 1 && planCuota > 0 && !!category && /^\d{4}-\d{2}$/.test(firstMonth) &&
        (type === 'cuotas' || (principal ?? 0) > 0),
  );

  function ensureCategory() {
    if (!cats.includes(category)) {
      category = type === 'prestamo' && cats.includes('Préstamos') ? 'Préstamos' : (cats[0] ?? '');
    }
  }
  ensureCategory();

  function setType(t: FormType) {
    if (editing) return;
    const prev = type;
    type = t;
    if (t === 'prestamo' && n === 6) n = 12;
    if (t === 'prestamo' && cats.includes('Préstamos')) category = 'Préstamos';
    else if (prev === 'prestamo' && category === 'Préstamos') category = cats[0] ?? '';
    ensureCategory();
  }

  function save(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    const desc = description.trim();
    if (type === 'expense' || type === 'income') {
      const data = {
        kind: type,
        description: desc,
        amount: amount ?? 0,
        category,
        date,
        recurring,
        endMonth: recurring && endMonth ? endMonth : undefined,
        note: note.trim() || undefined,
      };
      if (editMov) wallet.updateMovement(editMov.id, data);
      else wallet.addMovement(data);
      toasts.show(editMov ? 'Cambios guardados' : type === 'income' ? 'Ingreso guardado' : 'Gasto guardado');
      router.go(editMov ? 'movimientos' : 'inicio');
    } else {
      const data = {
        type,
        description: desc || (type === 'prestamo' ? 'Préstamo' : 'Compra en cuotas'),
        category,
        principal: type === 'prestamo' ? (principal ?? 0) : cuotasTotal,
        installments: nInt,
        installmentAmount: Math.round(planCuota * 100) / 100,
        rate: type === 'prestamo' ? (rate ?? 0) : undefined,
        firstMonth,
        date,
        note: note.trim() || undefined,
      };
      if (editPlan) wallet.updatePlan(editPlan.id, data);
      else wallet.addPlan(data);
      toasts.show(editPlan ? 'Cambios guardados' : `${nInt} cuotas de ${fmt(planCuota)} guardadas`);
      router.go('cuotas');
    }
  }

  function remove() {
    if (editMov) {
      const r = wallet.removeMovement(editMov.id);
      if (r) toasts.show('Movimiento borrado', { label: 'Deshacer', run: () => wallet.restoreMovement(r) });
      router.go('movimientos');
    } else if (editPlan) {
      const r = wallet.removePlan(editPlan.id);
      if (r) toasts.show('Plan de cuotas borrado', { label: 'Deshacer', run: () => wallet.restorePlan(r) });
      router.go('cuotas');
    }
  }
</script>

<div class="wrap">
  <div class="top">
    <h1>{editing ? 'Editar' : 'Cargar'}</h1>
    {#if editing}
      <button class="btn ghost small" onclick={() => history.length > 1 ? history.back() : router.go('inicio')}>Cancelar</button>
    {/if}
  </div>

  <div class="seg types" role="group" aria-label="Tipo de movimiento">
    <button type="button" aria-pressed={type === 'expense'} disabled={editing && type !== 'expense'} onclick={() => setType('expense')}>Gasto</button>
    <button type="button" aria-pressed={type === 'income'} disabled={editing && type !== 'income'} onclick={() => setType('income')}>Ingreso</button>
    <button type="button" aria-pressed={type === 'cuotas'} disabled={editing && type !== 'cuotas'} onclick={() => setType('cuotas')}>En cuotas</button>
    <button type="button" aria-pressed={type === 'prestamo'} disabled={editing && type !== 'prestamo'} onclick={() => setType('prestamo')}>Préstamo</button>
  </div>

  <form class="layout" onsubmit={save}>
    <div class="fields card">
      {#if type === 'expense' || type === 'income'}
        <label class="field">
          <span>Monto</span>
          <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={amount} required />
        </label>
      {:else if type === 'cuotas'}
        <div class="seg" role="group" aria-label="Qué valor conocés">
          <button type="button" aria-pressed={mode === 'total'} onclick={() => (mode = 'total')}>Sé el total</button>
          <button type="button" aria-pressed={mode === 'cuota'} onclick={() => (mode = 'cuota')}>Sé la cuota</button>
        </div>
        {#if mode === 'total'}
          <label class="field">
            <span>Total de la compra</span>
            <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={total} />
          </label>
        {:else}
          <label class="field">
            <span>Valor de cada cuota</span>
            <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={cuotaInput} />
          </label>
        {/if}
      {:else}
        <label class="field">
          <span>Monto del préstamo</span>
          <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={principal} />
        </label>
      {/if}

      {#if isPlan}
        <div class="field">
          <span>Cantidad de cuotas</span>
          <div class="chips">
            {#each QUICK_N as q}
              <button type="button" class="chip" aria-pressed={nInt === q} onclick={() => (n = q)}>{q}</button>
            {/each}
            <input class="input chip-input" type="number" inputmode="numeric" min="1" max="120" step="1" placeholder="Otra"
              value={QUICK_N.includes(nInt) ? '' : n}
              oninput={(e) => { const v = (e.currentTarget as HTMLInputElement).valueAsNumber; n = isFinite(v) ? v : null; }}
              aria-label="Otra cantidad de cuotas" />
          </div>
        </div>

        {#if type === 'prestamo'}
          <label class="check">
            <input type="checkbox" bind:checked={knowCuota} />
            <span>Ya sé el valor de la cuota que me pasó el banco</span>
          </label>
          {#if knowCuota}
            <label class="field">
              <span>Valor de cada cuota</span>
              <input class="input" type="number" inputmode="decimal" min="0" step="0.01" bind:value={cuotaInput} />
            </label>
          {:else}
            <label class="field">
              <span>Tasa nominal anual (TNA %)</span>
              <input class="input" type="number" inputmode="decimal" min="0" max="999" step="0.01" placeholder="Ej: 62" bind:value={rate} />
            </label>
          {/if}
        {/if}
      {/if}

      <label class="field">
        <span>Descripción</span>
        <input class="input" type="text" maxlength="80" placeholder={type === 'cuotas' ? 'Ej: Heladera' : type === 'prestamo' ? 'Ej: Préstamo personal' : type === 'income' ? 'Ej: Sueldo' : 'Ej: Supermercado'} bind:value={description} />
      </label>

      <div class="two">
        <label class="field">
          <span>Categoría</span>
          <select class="input" bind:value={category}>
            {#each cats as c}<option value={c}>{c}</option>{/each}
          </select>
        </label>
        <label class="field">
          <span>{isPlan ? (type === 'prestamo' ? 'Fecha del préstamo' : 'Fecha de compra') : recurring ? 'Desde' : 'Fecha'}</span>
          <input class="input" type="date" bind:value={date} required />
        </label>
      </div>

      {#if type === 'expense' || type === 'income'}
        <label class="check">
          <input type="checkbox" bind:checked={recurring} />
          <span>Se repite todos los meses{type === 'expense' ? ' (alquiler, servicios, suscripciones)' : ' (sueldo)'}</span>
        </label>
        {#if recurring}
          <label class="field">
            <span>Hasta (opcional)</span>
            <input class="input" type="month" bind:value={endMonth} min={ymOf(date)} />
          </label>
        {/if}
      {/if}

      {#if isPlan}
        <div class="field">
          <span>Primera cuota</span>
          <div class="seg" role="group" aria-label="Primera cuota">
            <button type="button" aria-pressed={firstChoice === 'this'} onclick={() => (firstChoice = 'this')}>Mismo mes</button>
            <button type="button" aria-pressed={firstChoice === 'next'} onclick={() => (firstChoice = 'next')}>Mes siguiente</button>
            <button type="button" aria-pressed={firstChoice === 'custom'} onclick={() => { customFirst = firstMonth; firstChoice = 'custom'; }}>Elegir</button>
          </div>
          {#if firstChoice === 'custom'}
            <input class="input" type="month" bind:value={customFirst} aria-label="Mes de la primera cuota" />
          {/if}
        </div>
      {/if}

      <label class="field">
        <span>Nota (opcional)</span>
        <input class="input" type="text" maxlength="140" bind:value={note} />
      </label>
    </div>

    <aside class="summary">
      {#if isPlan}
        <div class="result" style:--c={type === 'prestamo' ? 'var(--s-loans)' : 'var(--s-cuotas)'}>
          <p class="small">{nInt || 0} cuotas de</p>
          <p class="cuota num">{planCuota > 0 ? fmtCents(planCuota) : '$ 0'}</p>
          <dl>
            {#if type === 'prestamo'}
              <div><dt>Total a devolver</dt><dd class="num">{fmt(loanTotal)}</dd></div>
              <div><dt>Intereses</dt><dd class="num">{fmt(loanInterest)}</dd></div>
            {:else}
              <div><dt>Total</dt><dd class="num">{fmt(cuotasTotal)}</dd></div>
            {/if}
            <div><dt>Desde</dt><dd>{monthName(firstMonth)}</dd></div>
            <div><dt>Hasta</dt><dd>{monthName(lastMonth)}</dd></div>
          </dl>
          {#if timeline.length}
            <div class="timeline" aria-hidden="true">
              {#each timeline as m, i}
                <span class="tl" title={monthShort(m)}>
                  {#if i === 0 || (i === timeline.length - 1 && i > 2)}<em>{monthShort(m)}</em>{/if}
                </span>
              {/each}
            </div>
          {/if}
        </div>
        {#if schedule.length}
          <button type="button" class="btn ghost small" onclick={() => (showSchedule = !showSchedule)}>
            {showSchedule ? 'Ocultar' : 'Ver'} tabla de amortización
          </button>
          {#if showSchedule}
            <div class="scroll">
              <table>
                <thead><tr><th>N°</th><th>Mes</th><th>Interés</th><th>Capital</th><th>Saldo</th></tr></thead>
                <tbody>
                  {#each schedule as r}
                    <tr>
                      <td>{r.number}</td><td>{monthShort(addMonths(firstMonth, r.number - 1))}</td>
                      <td class="num">{fmt(r.interest)}</td><td class="num">{fmt(r.capital)}</td><td class="num">{fmt(r.balance)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        {/if}
      {:else}
        <div class="result simple" class:inc={type === 'income'}>
          <p class="small">{type === 'income' ? 'Ingreso' : 'Gasto'}{recurring ? ' mensual' : ''}</p>
          <p class="cuota num">{type === 'income' ? '+' : '−'}{fmt(amount ?? 0)}</p>
          <p class="small">
            {#if recurring}
              Desde {monthName(ymOf(date))}{endMonth ? ` hasta ${monthName(endMonth)}` : ', sin fecha de fin'}.
            {:else}
              Cuenta en {monthName(ymOf(date))}.
            {/if}
          </p>
        </div>
      {/if}

      <button class="btn submit" type="submit" disabled={!valid}>
        {editing ? 'Guardar cambios' : type === 'prestamo' ? 'Guardar préstamo' : isPlan ? 'Guardar cuotas' : type === 'income' ? 'Guardar ingreso' : 'Guardar gasto'}
      </button>
      {#if editing}
        <button type="button" class="btn danger" onclick={remove}><Icon name="trash" size={18} /> Borrar</button>
      {/if}
    </aside>
  </form>
</div>

<style>
  .wrap { max-width: 980px; }
  .top { display: flex; justify-content: space-between; align-items: center; margin: 8px 0 16px; }
  .types { margin-bottom: 16px; }
  .types button { font-size: 14.5px; padding: 0 4px; }
  .types button:disabled { opacity: 0.4; cursor: default; }
  .layout { display: grid; gap: 16px; }
  @media (min-width: 900px) {
    .layout { grid-template-columns: minmax(0, 1fr) 340px; align-items: start; }
    .summary { position: sticky; top: 24px; }
  }
  .fields { display: grid; gap: 16px; }
  .two { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip {
    min-width: 48px; min-height: 44px; border-radius: 12px; border: 0; background: var(--field);
    font-weight: 700; font-variant-numeric: tabular-nums;
  }
  .chip[aria-pressed='true'] { background: var(--cobalt); color: #fff; }
  .chip-input { width: 92px; flex: none; }
  .check { display: flex; gap: 12px; align-items: center; min-height: 44px; cursor: pointer; }
  .check input { width: 22px; height: 22px; accent-color: var(--cobalt); flex: none; }

  .summary { display: grid; gap: 12px; }
  .result {
    --c: var(--s-expense, var(--ink));
    background: var(--ink); color: var(--bg); border-radius: var(--radius-l); padding: 20px; display: grid; gap: 6px;
    position: relative; overflow: hidden;
  }
  .result::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 6px; background: var(--c); }
  .result.simple { --c: var(--negative); }
  .result.simple.inc { --c: var(--income); }
  .result p.small { opacity: 0.75; }
  .cuota { font-family: var(--font-display); font-size: clamp(32px, 7vw, 42px); font-weight: 800; letter-spacing: -0.02em; line-height: 1.05; }
  .result dl { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin: 10px 0 0; }
  .result dt { font-size: 12.5px; opacity: 0.7; }
  .result dd { margin: 0; font-weight: 700; text-transform: capitalize; }
  .timeline { display: flex; gap: 3px; margin-top: 14px; padding-bottom: 18px; }
  .tl { position: relative; flex: 1; height: 10px; border-radius: 3px; background: var(--c); }
  .tl em { position: absolute; top: 14px; left: 0; font-style: normal; font-size: 11px; opacity: 0.75; white-space: nowrap; }
  .tl:last-child:not(:first-child) em { left: auto; right: 0; }
  .submit { width: 100%; min-height: 54px; font-size: 17px; }
  .summary .danger { width: 100%; }
  .scroll { overflow-x: auto; background: var(--surface); border-radius: var(--radius-m); box-shadow: var(--shadow); }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { padding: 8px 10px; text-align: right; border-bottom: 1px solid var(--line); }
  th:first-child, td:first-child, th:nth-child(2), td:nth-child(2) { text-align: left; }
  th { font-weight: 600; color: var(--muted); }
</style>
