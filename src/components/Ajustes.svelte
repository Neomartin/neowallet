<script lang="ts">
  import Icon from './Icon.svelte';
  import RatesBar from './RatesBar.svelte';
  import Spinner from './Spinner.svelte';
  import { track } from '../lib/busy.svelte';
  import { apiBase, DEFAULT_API, inClaude as runsInClaude, setApiBase } from '../lib/config';
  import { auth } from '../lib/auth.svelte';
  import { router } from '../lib/router.svelte';
  import { normalize, wallet } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { confirmDialog } from '../lib/confirm.svelte';
  import { currentYM, todayISO } from '../lib/dates';
  import { theme } from '../lib/theme.svelte';
  import { fmt, parseAmount } from '../lib/format';
  import { installmentsInMonth, movementARS, movementInMonth } from '../lib/calc';

  let catKind = $state<'expense' | 'income' | 'investment'>('expense');
  let newCat = $state('');
  let importText = $state('');
  let importError = $state('');
  let resetting = $state(false);
  let importing = $state(false);
  let downloading = $state(false);
  let apiUrl = $state(apiBase());
  let testing = $state(false);
  let downloads = $state<{ save(o: { filename: string; data: string | Blob }): Promise<unknown> } | null>(null);
  const inClaude = typeof (globalThis as any).claude?.use === 'function';

  $effect(() => {
    if (inClaude) {
      (globalThis as any).claude.use('downloads').then((d: any) => (downloads = d)).catch(() => {});
    }
  });

  let newCard = $state('');
  let newBank = $state('');
  let newLimit = $state('');
  const cards = $derived(wallet.state.cards);
  const nowYM = currentYM();
  /** Consumo del mes actual por tarjeta. */
  const used = $derived.by(() => {
    const t = new Map<string, number>();
    for (const m of wallet.state.movements)
      if (m.kind === 'expense' && m.card && movementInMonth(m, nowYM)) t.set(m.card, (t.get(m.card) ?? 0) + movementARS(m, wallet.state.rates));
    for (const e of installmentsInMonth(wallet.state.plans, nowYM, wallet.state.rates))
      if (e.plan.card) t.set(e.plan.card, (t.get(e.plan.card) ?? 0) + e.amount);
    return t;
  });
  function addCard(e: SubmitEvent) {
    e.preventDefault();
    const name = newCard.trim();
    if (!name || cards.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    const limit = parseAmount(newLimit);
    wallet.setCards([...cards, { name, bank: newBank.trim() || undefined, limit: limit && limit > 0 ? limit : undefined }]);
    newCard = newBank = newLimit = '';
  }
  async function removeCard(name: string) {
    const ok = await confirmDialog.ask({
      title: `¿Quitar la tarjeta ${name}?`, message: 'Los movimientos y cuotas que la usan no se borran.', confirmLabel: 'Quitar', danger: true,
    });
    if (ok) wallet.setCards(cards.filter((x) => x.name !== name));
  }

  const cats = $derived(wallet.state.categories[catKind]);
  const json = () => JSON.stringify($state.snapshot(wallet.state), null, 2);
  const filename = () => `neowallet-${todayISO()}.json`;

  function addCat(e: SubmitEvent) {
    e.preventDefault();
    const c = newCat.trim();
    if (!c || cats.includes(c)) return;
    wallet.setCategories(catKind, [...cats, c]);
    newCat = '';
  }

  async function removeCat(c: string) {
    const ok = await confirmDialog.ask({
      title: `¿Quitar la categoría ${c}?`, message: 'Lo que ya cargaste con esa categoría se mantiene.', confirmLabel: 'Quitar', danger: true,
    });
    if (ok) wallet.setCategories(catKind, cats.filter((x) => x !== c));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(json());
      toasts.show('Copiado. Guardalo en un archivo o nota.');
    } catch {
      toasts.show('No se pudo copiar. Probá descargar el archivo.');
    }
  }

  async function download() {
    downloading = true;
    try {
      if (downloads) {
        try {
          await track(downloads.save({ filename: filename(), data: json() }));
        } catch {
          toasts.show('La descarga se canceló.');
        }
        return;
      }
      const url = URL.createObjectURL(new Blob([json()], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: filename() });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      downloading = false;
    }
  }

  async function doImport(text: string) {
    importError = '';
    let parsed: ReturnType<typeof normalize> = null;
    try {
      parsed = normalize(JSON.parse(text));
    } catch {
      parsed = null;
    }
    if (!parsed) {
      importError = 'El texto no es una copia válida de NeoWallet.';
      return;
    }
    const ok = await confirmDialog.ask({
      title: '¿Restaurar esta copia?', message: 'Reemplaza todo lo que tenés cargado ahora por el contenido de la copia.', confirmLabel: 'Restaurar', danger: true,
    });
    if (!ok) return;
    importing = true;
    try {
      const n = `${parsed.movements.length} movimientos y ${parsed.plans.length} planes de cuotas`;
      const r = await wallet.replaceAll(parsed);
      importText = '';
      toasts.show(r === 'failed' ? `Restaurado en este dispositivo (${n}). No se pudo subir todo a tu cuenta.` : `Restaurado: ${n}`);
    } finally {
      importing = false;
    }
  }

  async function askReset() {
    const ok = await confirmDialog.ask({
      title: '¿Borrar todo?', message: 'Se borran todos los movimientos y cuotas. Las categorías se mantienen. No se puede deshacer.', confirmLabel: 'Sí, borrar todo', danger: true,
    });
    if (ok) await resetAll();
  }

  async function resetAll() {
    resetting = true;
    try {
      await wallet.startEmpty();
      toasts.show('Datos borrados');
    } finally {
      resetting = false;
    }
  }

  async function connect(e?: SubmitEvent) {
    e?.preventDefault();
    const url = apiUrl.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) {
      toasts.show('La URL tiene que empezar con https://');
      return;
    }
    // Una sesión es de un servidor: si cambia la URL, la sesión anterior ya no sirve.
    if (url !== apiBase() && auth.authed) auth.expire();
    setApiBase(url);
    testing = true;
    try {
      if (!url) {
        await wallet.loadRemote();
        toasts.show('API desactivada. Los datos quedan en este dispositivo.');
        return;
      }
      if (!auth.authed) {
        toasts.show('URL guardada. Iniciá sesión para conectarte.');
        return;
      }
      const ok = await wallet.loadRemote();
      toasts.show(ok ? 'Conectado a tu cuenta' : 'No se pudo conectar. Revisá la URL y que tengas internet.');
    } finally {
      testing = false;
    }
  }

  async function signOut() {
    const n = wallet.pending;
    const ok = await confirmDialog.ask({
      title: '¿Cerrar sesión?',
      message: n
        ? `Tenés ${n} cambios sin subir que se pierden al cerrar sesión.`
        : 'Tus datos siguen guardados en tu cuenta. Este dispositivo queda sin ellos.',
      confirmLabel: 'Cerrar sesión',
      danger: n > 0,
    });
    if (!ok) return;
    await track(wallet.signOut());
    router.go('inicio');
  }

  async function onFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) await doImport(await track(f.text()));
  }
</script>

<h1 class="title">Ajustes</h1>

<div class="grid">
  {#if !inClaude && apiBase()}
    <section class="card">
      <h2>Cuenta</h2>
      {#if auth.user}
        <div class="who">
          {#if auth.user.picture}
            <img class="avatar" src={auth.user.picture} alt="" referrerpolicy="no-referrer" width="44" height="44" />
          {:else}
            <span class="avatar initial" aria-hidden="true">{(auth.user.name || auth.user.email).slice(0, 1).toUpperCase()}</span>
          {/if}
          <div class="whoinfo">
            <b>{auth.user.name || auth.user.email}</b>
            {#if auth.user.name}<span class="small muted">{auth.user.email}</span>{/if}
            <span class="small muted">{[auth.user.hasPassword && 'Email y contraseña', auth.user.hasGoogle && 'Google'].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        <p class="muted">Tus movimientos, cuotas, tarjetas, categorías, cotizaciones y preferencias se guardan en tu cuenta.</p>
        <div class="btns">
          <button class="btn ghost" onclick={signOut}>Cerrar sesión</button>
        </div>
      {:else}
        <p class="muted">Estás usando NeoWallet sin cuenta: los datos quedan solo en este navegador. Con una cuenta los ves desde cualquier dispositivo y no los perdés si borrás los datos del navegador.</p>
        <div class="btns">
          <button class="btn" onclick={() => auth.setGuest(false)}>Iniciar sesión o crear cuenta</button>
        </div>
      {/if}
    </section>
  {/if}

  <section class="card">
    <h2>Cotizaciones</h2>
    <p class="muted">El dólar blue se toma de DolarApi y la UVA de ArgentinaDatos (datos del BCRA). Se actualizan solas al abrir la app; tocá una para actualizarla o cargarla a mano.</p>
    <RatesBar />
  </section>

  <section class="card">
    <h2>Conexión con la API</h2>
    <p class="muted">Con la sesión iniciada, lo que cargás, editás o borrás se guarda en tu cuenta en el momento. Si no hay conexión, queda en este dispositivo y se sube después.</p>
    <form class="api" onsubmit={connect}>
      <label class="field">
        <span>URL base</span>
        <input class="input" type="url" inputmode="url" placeholder={DEFAULT_API} bind:value={apiUrl} autocapitalize="off" spellcheck="false" />
      </label>
      <div class="btns">
        <button class="btn" type="submit" disabled={testing}>
          {#if testing}<Spinner /> Probando{:else}Guardar y probar{/if}
        </button>
        {#if wallet.pending}
          <button type="button" class="btn ghost" disabled={testing || wallet.apiStatus === 'loading'} onclick={() => connect()}>
            Subir {wallet.pending} pendientes
          </button>
        {/if}
      </div>
    </form>
    <p class="small status" class:err={wallet.apiStatus === 'error'}>
      {#if wallet.apiStatus === 'ok'}Conectada.{:else if wallet.apiStatus === 'error'}Sin conexión con la API.{:else if wallet.apiStatus === 'loading'}<Spinner size={14} /> Conectando…{:else if runsInClaude()}Desactivada en la página de Claude, que bloquea las conexiones a otros sitios. Funciona en GitHub Pages o en tu computadora.{:else if apiBase() && !auth.authed}Sin sesión: iniciá sesión para guardar en tu cuenta.{:else}Desactivada: solo se guarda en este dispositivo.{/if}
      {#if wallet.pending} {wallet.pending} cambios sin subir.{/if}
    </p>
  </section>

  <section class="card">
    <h2>Categorías</h2>
    <div class="seg" role="group" aria-label="Tipo de categoría">
      <button aria-pressed={catKind === 'expense'} onclick={() => (catKind = 'expense')}>Gastos</button>
      <button aria-pressed={catKind === 'income'} onclick={() => (catKind = 'income')}>Ingresos</button>
      <button aria-pressed={catKind === 'investment'} onclick={() => (catKind = 'investment')}>Inversiones</button>
    </div>
    <ul class="cats">
      {#each cats as c (c)}
        <li>
          <span>{c}</span>
          <button class="x" aria-label={`Quitar ${c}`} onclick={() => removeCat(c)} disabled={cats.length <= 1}><Icon name="close" size={16} /></button>
        </li>
      {/each}
    </ul>
    <form class="add" onsubmit={addCat}>
      <input class="input" placeholder="Nueva categoría" maxlength="30" bind:value={newCat} aria-label="Nueva categoría" />
      <button class="btn" type="submit" disabled={!newCat.trim()}>Agregar</button>
    </form>
    <p class="small muted">Quitar una categoría no cambia los movimientos que ya la usan.</p>
  </section>

  <section class="card">
    <h2>Apariencia</h2>
    <div class="seg" role="group" aria-label="Tema">
      <button aria-pressed={theme.mode === 'auto'} onclick={() => theme.set('auto')}>Automático</button>
      <button aria-pressed={theme.mode === 'light'} onclick={() => theme.set('light')}>Claro</button>
      <button aria-pressed={theme.mode === 'dark'} onclick={() => theme.set('dark')}>Oscuro</button>
    </div>
    <p class="small muted">Automático sigue la configuración de tu celular o computadora.</p>
  </section>

  <section class="card">
    <h2>Tarjetas</h2>
    <p class="muted">Cargá tus tarjetas y después asignales los consumos al cargar un gasto o una compra en cuotas.</p>
    <ul class="cardlist">
      {#each cards as c (c.name)}
        {@const u = used.get(c.name) ?? 0}
        <li>
          <div class="cinfo">
            <b>{c.name}</b>
            <span class="small muted">{c.bank || 'Sin banco'} · este mes {fmt(u)}{c.limit ? ' de ' + fmt(c.limit) : ''}</span>
            {#if c.limit}<span class="bar" aria-hidden="true"><i style:width={Math.min(100, (u / c.limit) * 100) + '%'} class:over={u > c.limit}></i></span>{/if}
          </div>
          <button class="x" aria-label={`Quitar ${c.name}`} onclick={() => removeCard(c.name)}><Icon name="close" size={16} /></button>
        </li>
      {/each}
    </ul>
    <form class="cardform" onsubmit={addCard}>
      <input class="input" placeholder="Nombre (ej: Visa Galicia)" maxlength="30" bind:value={newCard} aria-label="Nombre de la tarjeta" />
      <input class="input" placeholder="Banco (opcional)" maxlength="30" bind:value={newBank} aria-label="Banco" />
      <input class="input" inputmode="decimal" placeholder="Límite en pesos (opcional)" bind:value={newLimit} aria-label="Límite" />
      <button class="btn" type="submit" disabled={!newCard.trim()}>Agregar tarjeta</button>
    </form>
    <p class="small muted">Con la sesión iniciada, las tarjetas se guardan en tu cuenta; sin cuenta, solo en este dispositivo. Quitar una no cambia los gastos que ya la usan.</p>
  </section>

  <section class="card">
    <h2>Tus datos</h2>
    <p class="muted">
      {#if wallet.sync === 'synced' || wallet.sync === 'saving'}
        Se guardan en tu cuenta de Claude, privados: solo vos los ves, desde cualquier dispositivo.
      {:else if auth.authed}
        Se guardan en tu cuenta de NeoWallet, privados: solo vos los ves, desde cualquier dispositivo donde inicies sesión. Hacé una copia de vez en cuando por las dudas.
      {:else}
        Se guardan en este navegador. Hacé una copia de vez en cuando para no perderlos.
      {/if}
    </p>

    <h3>Hacer una copia</h3>
    <div class="btns">
      <button class="btn ghost" onclick={copy}><Icon name="copy" size={18} /> Copiar datos</button>
      {#if !inClaude || downloads}
        <button class="btn ghost" onclick={download} disabled={downloading}>
          {#if downloading}<Spinner />{:else}<Icon name="down" size={18} />{/if} Descargar archivo
        </button>
      {/if}
    </div>

    <h3>Restaurar una copia</h3>
    <label class="btn ghost file">
      <Icon name="up" size={18} /> Elegir archivo .json
      <input type="file" accept="application/json,.json" onchange={onFile} />
    </label>
    <textarea class="input" rows="3" placeholder="O pegá acá los datos copiados" bind:value={importText}></textarea>
    {#if importError}<p class="err small">{importError}</p>{/if}
    <button class="btn" disabled={!importText.trim() || importing} onclick={() => doImport(importText)}>
      {#if importing}<Spinner /> Restaurando{:else}Restaurar{/if}
    </button>
    <p class="small muted">Restaurar reemplaza todo lo que tenés cargado ahora.</p>
  </section>

  <section class="card">
    <h2>Empezar de nuevo</h2>
    <p class="muted">Borra todos los movimientos y cuotas. Las categorías se mantienen.</p>
    <div class="btns">
      <button class="btn danger" disabled={resetting} onclick={askReset}>
        {#if resetting}<Spinner /> Borrando{:else}Borrar todo{/if}
      </button>
      <button class="btn ghost" onclick={() => { wallet.loadSample(); toasts.show('Datos de ejemplo cargados'); }}>Ver datos de ejemplo</button>
    </div>
  </section>
</div>

<style>
  .cardlist { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 8px; }
  .cardlist li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-radius: var(--radius-m); background: var(--field); }
  .cinfo { display: grid; gap: 4px; flex: 1; min-width: 0; }
  .bar { display: block; height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--cobalt); }
  .bar i.over { background: var(--negative); }
  .cardform { display: grid; gap: 8px; margin-bottom: 8px; }
  .title { margin: 8px 0 16px; }
  .grid { display: grid; gap: 16px; }
  @media (min-width: 900px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  section { display: grid; gap: 12px; }
  h3 { margin-top: 6px; }
  .cats { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  .cats li { display: inline-flex; align-items: center; gap: 2px; padding-left: 14px; background: var(--field); border-radius: 999px; min-height: 40px; }
  .x { width: 36px; height: 36px; border: 0; background: none; color: var(--muted); border-radius: 50%; display: grid; place-items: center; }
  .x:hover { color: var(--negative); }
  .x:disabled { opacity: 0.3; }
  .add { display: flex; gap: 8px; }
  .btns { display: flex; flex-wrap: wrap; gap: 8px; }
  .file { position: relative; overflow: hidden; justify-self: start; }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .err { color: var(--negative); }
  .api { display: grid; gap: 12px; }
  .who { display: flex; align-items: center; gap: 12px; }
  .whoinfo { display: grid; gap: 2px; min-width: 0; }
  .whoinfo b, .whoinfo span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex: none; }
  .avatar.initial { display: grid; place-items: center; background: var(--cobalt-soft); color: var(--cobalt); font-weight: 800; font-size: 18px; }
  .status { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; color: var(--muted); }
  .status.err { color: var(--negative); }
  textarea.input { min-height: 90px; resize: vertical; font-family: ui-monospace, monospace; font-size: 14px; }
</style>
