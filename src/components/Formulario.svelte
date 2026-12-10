<script lang="ts">
  import { LENDERS } from '../lib/lenders';
  import Icon from './Icon.svelte';
  import RatesBar from './RatesBar.svelte';
  import Spinner from './Spinner.svelte';
  import type { SaveResult } from '../lib/store.svelte';
  import type { Currency, Kind, PlanType } from '../lib/types';
  import { unitRate } from '../lib/rates';
  import { amortization, fixedInstallment, frenchInstallment } from '../lib/calc';
  import { addMonths, monthName, monthShort, todayISO, ymOf } from '../lib/dates';
  import { fmt, fmtCents, fmtCur, fmtRate } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { wallet } from '../lib/store.svelte';
  import { confirmDialog } from '../lib/confirm.svelte';
  import { toasts } from '../lib/toast.svelte';

  type FormType = 'expense' | 'income' | 'investment' | 'cuotas' | 'prestamo';

  const editMov = router.params.mov ? wallet.state.movements.find((m) => m.id === router.params.mov) : undefined;
  const editPlan = router.params.plan ? wallet.state.plans.find((p) => p.id === router.params.plan) : undefined;
  const editing = Boolean(editMov || editPlan);
  const fromHome = router.params.from === 'inicio';

  const initialType: FormType = editPlan
    ? editPlan.type
    : editMov
      ? editMov.kind
      : (['expense', 'income', 'investment', 'cuotas', 'prestamo'] as FormType[]).includes(router.params.type as FormType)
        ? (router.params.type as FormType)
        : 'expense';

  let type = $state<FormType>(initialType);
  let description = $state(editMov?.description ?? editPlan?.description ?? '');
  let category = $state(editMov?.category ?? editPlan?.category ?? '');
  let date = $state(editMov?.date ?? editPlan?.date ?? todayISO());
  let note = $state(editMov?.note ?? editPlan?.note ?? '');
  let card = $state(editMov?.card ?? editPlan?.card ?? '');
  let onCard = $state(Boolean(editMov?.card ?? editPlan?.card));
  const canCard = $derived(type === 'expense' || type === 'cuotas');
  const cards = $derived([...new Set([...wallet.state.cards.map((c) => c.name), ...(card ? [card] : [])])]);
  // entidad del préstamo
  let lender = $state(editPlan?.lender ?? '');
  const knownLender = (v: string) => LENDERS.some((l) => l.name === v);
  let otherLender = $state(!!editPlan?.lender && !knownLender(editPlan.lender));
  function pickLender(v: string) {
    otherLender = false;
    lender = lender === v ? '' : v;
  }
  function setOtherLender() {
    if (!otherLender && knownLender(lender)) lender = '';
    otherLender = true;
  }
  function setOnCard(v: boolean) {
    onCard = v;
    if (v && !card) card = wallet.state.cards[0]?.name ?? '';
  }

  // moneda y cotización
  let currency = $state<Currency>(editMov?.currency ?? editPlan?.currency ?? 'ARS');
  let fxMode = $state<'live' | 'fixed'>((editMov?.fx ?? editPlan?.fx) ? 'fixed' : 'live');
  let fx = $state<number | null>(editMov?.fx ?? editPlan?.fx ?? null);

  // simple
  let payChoice = $state<'same' | 'next' | 'custom'>(
    editMov ? (editMov.billMonth && editMov.billMonth !== ymOf(editMov.date) ? 'custom' : 'same') : 'same',
  );
  let customPay = $state(editMov?.billMonth ?? addMonths(ymOf(todayISO()), 1));
  let amount = $state<number | null>(editMov?.amount ?? null);
  let recurring = $state(editMov?.recurring ?? false);
  let endMonth = $state(editMov?.endMonth ?? '');

  // cuotas y préstamo
  let mode = $state<'total' | 'cuota'>('total');
  let total = $state<number | null>(editPlan?.type === 'cuotas' ? editPlan.principal : null);
  // En un préstamo, principal 0 = "no sé cuánto fue": se cargó solo la cuota y la cantidad de meses.
  let principal = $state<number | null>(editPlan?.type === 'prestamo' ? editPlan.principal || null : null);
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
  const CUR_LABEL: Record<Currency, string> = { ARS: 'Pesos', USD: 'Dólares', UVA: 'UVA' };

  const currencies = $derived<Currency[]>(type === 'prestamo' ? ['ARS', 'USD', 'UVA'] : ['ARS', 'USD']);
  const foreign = $derived(currency !== 'ARS');
  /** Pesos por unidad para mostrar equivalentes. */
  const perUnit = $derived(unitRate(currency, fxMode === 'fixed' ? (fx ?? undefined) : undefined, wallet.state.rates));
  const billMonth = $derived(
    payChoice === 'same' ? ymOf(date) : payChoice === 'next' ? addMonths(ymOf(date), 1) : customPay,
  );
  const unitWord = $derived(currency === 'USD' ? 'dólar' : 'UVA');

  // Préstamo UVA: el banco suele informar el monto en pesos; lo pasamos a UVAs con la cotización.
  let uvaPesos = $state<number | null>(null);
  function pesosToUva() {
    const r = wallet.state.rates.UVA?.value;
    if (!uvaPesos || !r) return;
    const uvas = Math.round((uvaPesos / r) * 100) / 100;
    // Pasa al campo que se está completando: la cuota si es lo único que sabés, o el monto del préstamo.
    if (knowCuota) cuotaInput = uvas;
    else principal = uvas;
  }

  function setCurrency(c: Currency) {
    currency = c;
    // Los consumos en dólares con tarjeta suelen pagarse en el resumen del mes siguiente.
    if (!editing && c === 'USD' && payChoice === 'same') payChoice = 'next';
    if (!editing && c === 'ARS' && payChoice === 'next') payChoice = 'same';
  }

  const isPlan = $derived(type === 'cuotas' || type === 'prestamo');
  const isMov = $derived(type === 'expense' || type === 'income' || type === 'investment');
  const cats = $derived(type === 'income' ? wallet.state.categories.income : type === 'investment' ? wallet.state.categories.investment : wallet.state.categories.expense);
  const nInt = $derived(Math.max(0, Math.min(120, Math.round(n ?? 0))));

  const cuotasCuota = $derived(mode === 'total' ? fixedInstallment(total ?? 0, nInt) : (cuotaInput ?? 0));
  const cuotasTotal = $derived(mode === 'total' ? (total ?? 0) : (cuotaInput ?? 0) * nInt);

  const loanCuota = $derived(knowCuota ? (cuotaInput ?? 0) : frenchInstallment(principal ?? 0, rate ?? 0, nInt));
  const loanTotal = $derived(loanCuota * nInt);
  /** Capital del préstamo si se conoce (0 = no se cargó). */
  const knownPrincipal = $derived((principal ?? 0) > 0 ? (principal ?? 0) : 0);
  const loanInterest = $derived(knownPrincipal > 0 ? Math.max(0, loanTotal - knownPrincipal) : 0);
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

  /** Qué falta para poder guardar. Vacío = está todo. */
  const missing = $derived.by(() => {
    if (isMov) {
      if (!((amount ?? 0) > 0)) return 'Falta el monto';
      if (!/^\d{4}-\d{2}$/.test(billMonth)) return 'Elegí el mes de pago';
    } else {
      if (type === 'cuotas' && !(planCuota > 0)) return mode === 'total' ? 'Falta el total de la compra' : 'Falta el valor de cada cuota';
      if (type === 'prestamo' && !knowCuota && !((principal ?? 0) > 0)) return 'Falta el monto del préstamo';
      if (!(nInt >= 1)) return 'Falta la cantidad de cuotas';
      if (type === 'prestamo' && knowCuota && !(planCuota > 0)) return 'Falta el valor de cada cuota';
      if (!/^\d{4}-\d{2}$/.test(firstMonth)) return 'Elegí el mes de la primera cuota';
    }
    if (!category) return 'Elegí una categoría';
    if (foreign && fxMode === 'fixed' && !((fx ?? 0) > 0)) return 'Falta la cotización fija';
    return '';
  });
  const valid = $derived(!missing);
  let saving = $state(false);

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
    if (t !== 'prestamo' && currency === 'UVA') currency = 'ARS';
    if (t === 'prestamo' && n === 6) n = 12;
    if (t === 'prestamo' && cats.includes('Préstamos')) category = 'Préstamos';
    else if (prev === 'prestamo' && category === 'Préstamos') category = cats[0] ?? '';
    ensureCategory();
  }

  function report(r: SaveResult, okText: string) {
    if (r === 'failed') {
      toasts.show('Guardado en este dispositivo. No hubo conexión con la API; se vuelve a intentar al abrir la app.');
    } else {
      toasts.show(okText);
    }
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    if (!valid) {
      toasts.show(missing);
      return;
    }
    saving = true;
    try {
      const desc = description.trim();
      if (isMov) {
        const data = {
          kind: type as Kind,
          description: desc,
          amount: amount ?? 0,
          currency: foreign ? currency : undefined,
          fx: foreign && fxMode === 'fixed' ? (fx ?? undefined) : undefined,
          billMonth: billMonth !== ymOf(date) ? billMonth : undefined,
          category,
          date,
          recurring,
          endMonth: recurring && endMonth ? endMonth : undefined,
          card: type === 'expense' && onCard && card ? card : undefined,
          note: note.trim() || undefined,
        };
        const r = editMov ? await wallet.updateMovement(editMov.id, data) : await wallet.addMovement(data);
        report(r, editMov ? 'Cambios guardados' : type === 'income' ? 'Ingreso guardado' : type === 'investment' ? 'Inversión guardada' : 'Gasto guardado');
        router.go(editMov && !fromHome ? 'movimientos' : 'inicio');
      } else {
        const data = {
          type: type as PlanType,
          description: desc || (type === 'prestamo' ? 'Préstamo' : 'Compra en cuotas'),
          category,
          principal: type === 'prestamo' ? knownPrincipal : cuotasTotal,
          installments: nInt,
          installmentAmount: Math.round(planCuota * 100) / 100,
          rate: type === 'prestamo' ? (rate ?? 0) : undefined,
          currency: foreign ? currency : undefined,
          fx: foreign && fxMode === 'fixed' ? (fx ?? undefined) : undefined,
          firstMonth,
          date,
          card: type === 'cuotas' && onCard && card ? card : undefined,
          lender: type === 'prestamo' && lender.trim() ? lender.trim() : undefined,
          note: note.trim() || undefined,
        };
        const r = editPlan ? await wallet.updatePlan(editPlan.id, data) : await wallet.addPlan(data);
        report(r, editPlan ? 'Cambios guardados' : `${nInt} cuotas de ${fmtCur(planCuota, currency)} guardadas`);
        router.go('cuotas');
      }
    } finally {
      saving = false;
    }
  }

  async function remove() {
    const what = editMov ? 'este movimiento' : editPlan?.type === 'prestamo' ? 'este préstamo' : 'estas cuotas';
    const ok = await confirmDialog.ask({
      title: `¿Borrar ${what}?`, message: 'Después podés deshacerlo desde el aviso.', confirmLabel: 'Borrar', danger: true,
    });
    if (!ok) return;
    if (editMov) {
      const r = wallet.removeMovement(editMov.id);
      if (r) toasts.show('Movimiento borrado', { label: 'Deshacer', run: () => wallet.restoreMovement(r) });
      router.go(fromHome ? 'inicio' : 'movimientos');
    } else if (editPlan) {
      const r = wallet.removePlan(editPlan.id);
      if (r) toasts.show('Plan de cuotas borrado', { label: 'Deshacer', run: () => wallet.restorePlan(r) });
      router.go('cuotas');
    }
  }
</script>

<div class="wrap">
  <!-- Barra fija arriba: el botón Guardar queda a mano aunque el teclado tape el resto. -->
  <div class="savebar">
    <h1>{editing ? 'Editar' : 'Cargar'}</h1>
    <div class="bar-actions">
      {#if editing}
        <button type="button" class="btn ghost" onclick={() => (history.length > 1 ? history.back() : router.go('inicio'))}>Cancelar</button>
      {/if}
      <button class="btn save" type="submit" aria-label={saving ? 'Guardando' : 'Guardar'} title="Guardar" form="entry-form" aria-disabled={!valid} disabled={saving}>
        {#if saving}<Spinner />{:else}<Icon name="check" size={22} />{/if}
      </button>
    </div>
  </div>

  <div class="seg types" role="group" aria-label="Tipo de movimiento">
    <button type="button" aria-pressed={type === 'expense'} disabled={editing && type !== 'expense'} onclick={() => setType('expense')}>Gasto</button>
    <button type="button" aria-pressed={type === 'income'} disabled={editing && type !== 'income'} onclick={() => setType('income')}>Ingreso</button>
    <button type="button" aria-pressed={type === 'investment'} disabled={editing && type !== 'investment'} onclick={() => setType('investment')}>Inversión</button>
    <button type="button" aria-pressed={type === 'cuotas'} disabled={editing && type !== 'cuotas'} onclick={() => setType('cuotas')}>En cuotas</button>
    <button type="button" aria-pressed={type === 'prestamo'} disabled={editing && type !== 'prestamo'} onclick={() => setType('prestamo')}>Préstamo</button>
  </div>

  <form class="layout" id="entry-form" onsubmit={save} novalidate>
    <div class="fields card">
      <div class="field">
        <span>Moneda</span>
        <div class="seg" role="group" aria-label="Moneda">
          {#each currencies as c}
            <button type="button" aria-pressed={currency === c} onclick={() => setCurrency(c)}>{CUR_LABEL[c]}</button>
          {/each}
        </div>
      </div>
      {#if isMov}
        <label class="field">
          <span>Monto{foreign ? ' en dólares' : ''}</span>
          <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={amount} required />
        </label>
      {:else if type === 'cuotas'}
        <div class="seg" role="group" aria-label="Qué valor conocés">
          <button type="button" aria-pressed={mode === 'total'} onclick={() => (mode = 'total')}>Sé el total</button>
          <button type="button" aria-pressed={mode === 'cuota'} onclick={() => (mode = 'cuota')}>Sé la cuota</button>
        </div>
        {#if mode === 'total'}
          <label class="field">
            <span>Total de la compra{foreign ? ' en dólares' : ''}</span>
            <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={total} />
          </label>
        {:else}
          <label class="field">
            <span>Valor de cada cuota{foreign ? ' en dólares' : ''}</span>
            <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={cuotaInput} />
          </label>
        {/if}
      {:else}
        <div class="seg" role="group" aria-label="Qué valor conocés">
          <button type="button" aria-pressed={!knowCuota} onclick={() => (knowCuota = false)}>Sé el monto</button>
          <button type="button" aria-pressed={knowCuota} onclick={() => (knowCuota = true)}>Sé la cuota</button>
        </div>
        {#if !knowCuota}
          <label class="field">
            <span>Monto del préstamo{currency === 'USD' ? ' en dólares' : currency === 'UVA' ? ' en UVAs' : ''}</span>
            <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={principal} />
          </label>
        {:else}
          <label class="field">
            <span>Valor de cada cuota{currency === 'USD' ? ' en dólares' : currency === 'UVA' ? ' en UVAs' : ''}</span>
            <input class="input big" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" bind:value={cuotaInput} />
          </label>
        {/if}
        {#if currency === 'UVA'}
          <div class="convert">
            <label class="field">
              <span>¿Lo tenés en pesos? Lo paso a UVAs</span>
              <input class="input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Monto en pesos" bind:value={uvaPesos} />
            </label>
            <button type="button" class="btn ghost" disabled={!uvaPesos || !wallet.state.rates.UVA} onclick={pesosToUva}>Convertir</button>
          </div>
          {#if !wallet.state.rates.UVA}
            <p class="small muted">Para convertir hace falta el valor de la UVA: cargalo más abajo, en Cotización.</p>
          {/if}
        {/if}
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
          {#if knowCuota}
            <label class="field">
              <span>Monto que te prestaron (opcional)</span>
              <input class="input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Si no lo recordás, dejalo vacío" bind:value={principal} />
              <small class="muted">Sirve para calcular los intereses. Las cuotas se calculan igual sin este dato.</small>
            </label>
          {:else}
            <label class="field">
              <span>Tasa nominal anual (TNA %)</span>
              <input class="input" type="number" inputmode="decimal" min="0" max="999" step="0.01" placeholder="Ej: 62" bind:value={rate} />
            </label>
          {/if}
        {/if}
      {/if}

      {#if foreign}
        <div class="field fxbox">
          <span>Cotización para pasar a pesos</span>
          <RatesBar only={currency === 'UVA' ? 'UVA' : 'USD'} />
          <div class="seg" role="group" aria-label="Qué cotización usar">
            <button type="button" aria-pressed={fxMode === 'live'} onclick={() => (fxMode = 'live')}>La del día</button>
            <button type="button" aria-pressed={fxMode === 'fixed'} onclick={() => { fxMode = 'fixed'; fx = fx ?? wallet.state.rates[currency as 'USD' | 'UVA']?.value ?? null; }}>Fijar una</button>
          </div>
          {#if fxMode === 'fixed'}
            <input class="input" type="number" inputmode="decimal" min="0" step="0.01" placeholder={`Pesos por ${unitWord}`} bind:value={fx} aria-label={`Pesos por ${unitWord}`} />
            <p class="small muted">Este {isPlan ? 'plan' : 'movimiento'} usa siempre este valor, aunque cambie la cotización.</p>
          {:else}
            <p class="small muted">Se recalcula cada vez que se actualiza la cotización.</p>
          {/if}
        </div>
      {/if}

      <label class="field">
        <span>Descripción</span>
        <input class="input" type="text" maxlength="80" placeholder={type === 'cuotas' ? 'Ej: Heladera' : type === 'prestamo' ? 'Ej: Préstamo personal' : type === 'income' ? 'Ej: Sueldo' : type === 'investment' ? 'Ej: Plazo fijo' : 'Ej: Supermercado'} bind:value={description} />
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

      {#if isMov}
        <div class="field">
          <span>{type === 'income' ? 'Se cobra' : type === 'investment' ? 'Se invierte' : 'Se paga'}</span>
          <div class="seg" role="group" aria-label="Mes de pago">
            <button type="button" aria-pressed={payChoice === 'same'} onclick={() => (payChoice = 'same')}>Mismo mes</button>
            <button type="button" aria-pressed={payChoice === 'next'} onclick={() => (payChoice = 'next')}>Mes siguiente</button>
            <button type="button" aria-pressed={payChoice === 'custom'} onclick={() => { customPay = billMonth; payChoice = 'custom'; }}>Elegir</button>
          </div>
          {#if payChoice === 'custom'}
            <input class="input" type="month" bind:value={customPay} aria-label="Mes de pago" />
          {/if}
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={recurring} />
          <span>Se repite todos los meses{type === 'expense' ? ' (alquiler, servicios, suscripciones)' : type === 'investment' ? ' (aporte mensual)' : ' (sueldo)'}</span>
        </label>
        {#if recurring}
          <label class="field">
            <span>Hasta (opcional)</span>
            <input class="input" type="month" bind:value={endMonth} min={billMonth} />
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

      {#if type === 'prestamo'}
        <div class="field">
          <span>Entidad (opcional)</span>
          <div class="chips" role="group" aria-label="Entidad">
            {#each LENDERS as l (l.name)}
              <button type="button" class="chip wide lender" style:--lc={l.color} aria-pressed={!otherLender && lender === l.name} onclick={() => pickLender(l.name)}><i aria-hidden="true"></i>{l.name}</button>
            {/each}
            <button type="button" class="chip wide" aria-pressed={otherLender} onclick={setOtherLender}>Otra</button>
          </div>
          {#if otherLender}
            <input class="input" type="text" maxlength="30" placeholder="Ej: Cooperativa, financiera…" bind:value={lender} aria-label="Nombre de la entidad" />
          {/if}
        </div>
      {/if}

      {#if canCard}
        <div class="field">
          <span>Pagado con</span>
          <div class="seg" role="group" aria-label="Medio de pago">
            <button type="button" aria-pressed={!onCard} onclick={() => setOnCard(false)}>Efectivo o débito</button>
            <button type="button" aria-pressed={onCard} onclick={() => setOnCard(true)}>Tarjeta</button>
          </div>
          {#if onCard}
            {#if cards.length}
              <div class="chips" role="group" aria-label="Tarjeta">
                {#each cards as c (c)}
                  <button type="button" class="chip wide" aria-pressed={card === c} onclick={() => (card = c)}>{c}</button>
                {/each}
              </div>
            {/if}
            <p class="small muted">Podés sumar o quitar tarjetas en Ajustes.</p>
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
          <p class="cuota num">{planCuota > 0 ? (foreign ? fmtCur(planCuota, currency) : fmtCents(planCuota)) : fmtCur(0, currency)}</p>
          {#if foreign}
            <p class="small">{perUnit > 0 ? `≈ ${fmt(planCuota * perUnit)} por mes con ${currency === 'UVA' ? 'la UVA' : 'el dólar'} a ${fmtRate(perUnit)}` : 'Falta la cotización para pasar a pesos'}</p>
          {/if}
          <dl>
            {#if type === 'prestamo'}
              <div><dt>Total a devolver</dt><dd class="num">{fmtCur(loanTotal, currency)}</dd></div>
              {#if knownPrincipal > 0}
                <div><dt>Intereses</dt><dd class="num">{fmtCur(loanInterest, currency)}</dd></div>
              {/if}
            {:else}
              <div><dt>Total</dt><dd class="num">{fmtCur(cuotasTotal, currency)}</dd></div>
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
                      <td class="num">{fmtCur(r.interest, currency)}</td><td class="num">{fmtCur(r.capital, currency)}</td><td class="num">{fmtCur(r.balance, currency)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        {/if}
      {:else}
        <div class="result simple" class:inc={type === 'income'} class:invest={type === 'investment'}>
          <p class="small">{type === 'income' ? 'Ingreso' : type === 'investment' ? 'Inversión' : 'Gasto'}{recurring ? ' mensual' : ''}</p>
          <p class="cuota num">{type === 'income' ? '+' : type === 'investment' ? '' : '−'}{fmtCur(amount ?? 0, currency)}</p>
          {#if foreign}
            <p class="small">{perUnit > 0 ? `≈ ${fmt((amount ?? 0) * perUnit)} con el dólar a ${fmtRate(perUnit)}` : 'Falta la cotización para pasar a pesos'}</p>
          {/if}
          <p class="small">
            {#if recurring}
              Desde {monthName(billMonth)}{endMonth ? ` hasta ${monthName(endMonth)}` : ', sin fecha de fin'}.
            {:else}
              Cuenta en {monthName(billMonth)}.
            {/if}
          </p>
        </div>
      {/if}

      {#if missing}<p class="small missing" role="status">{missing}</p>{/if}
      <button class="btn submit" type="submit" aria-disabled={!valid} disabled={saving}>
        {#if saving}<Spinner /> Guardando{:else}{editing ? 'Guardar cambios' : type === 'prestamo' ? 'Guardar préstamo' : isPlan ? 'Guardar cuotas' : type === 'income' ? 'Guardar ingreso' : type === 'investment' ? 'Guardar inversión' : 'Guardar gasto'}{/if}
      </button>
      {#if editing}
        <button type="button" class="btn danger" onclick={remove}><Icon name="trash" size={18} /> Borrar</button>
      {/if}
    </aside>
  </form>
</div>

<style>
  .wrap { max-width: 980px; }
  .savebar {
    position: sticky; top: 0; z-index: 25; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: calc(env(safe-area-inset-top) + 10px) 0 10px; margin-bottom: 8px;
    background: color-mix(in srgb, var(--bg) 94%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  }
  .savebar h1 { font-size: clamp(24px, 6vw, 34px); }
  .bar-actions { display: flex; gap: 8px; align-items: center; }
  .save { width: 48px; min-width: 48px; padding: 0; border-radius: 50%; box-shadow: 0 8px 18px -10px var(--cobalt); }
  .btn[aria-disabled='true'] { opacity: 0.55; }
  .missing { color: var(--negative); font-weight: 600; text-align: center; }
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
  .chip[aria-pressed='true'] { background: var(--cobalt); color: var(--on-cobalt); }
  .chip.wide { padding: 0 16px; }
  .chip.lender { display: inline-flex; align-items: center; gap: 8px; }
  .chip.lender i { width: 10px; height: 10px; border-radius: 50%; background: var(--lc); flex: none; }
  .chip.lender[aria-pressed='true'] { background: var(--lc); }
  .chip.lender[aria-pressed='true'] i { background: #fff; }
  .chip.lender[aria-pressed='true'] { color: #fff; }
  .chip-input { width: 92px; flex: none; }
  .fxbox { padding: 14px; border-radius: var(--radius-m); border: 1.5px solid var(--line); gap: 10px; }
  .convert { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }
  .convert .field { flex: 1 1 200px; }
  .check { display: flex; gap: 12px; align-items: center; min-height: 44px; cursor: pointer; }
  .check input { width: 22px; height: 22px; accent-color: var(--cobalt); flex: none; }

  .summary { display: grid; gap: 12px; }
  .result {
    --c: var(--s-expense, var(--ink));
    background: light-dark(var(--ink), var(--surface)); color: light-dark(var(--bg), var(--ink)); box-shadow: light-dark(none, inset 0 0 0 1px var(--line)); border-radius: var(--radius-l); padding: 20px; display: grid; gap: 6px;
    position: relative; overflow: hidden;
  }
  .result::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 6px; background: var(--c); }
  .result.simple { --c: var(--negative); }
  .result.simple.inc { --c: var(--income); }
  .result.simple.invest { --c: var(--s-invest); }
  .types button { font-size: 13.5px; }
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
