<script lang="ts">
  import Icon from './Icon.svelte';
  import RatesBar from './RatesBar.svelte';
  import Spinner from './Spinner.svelte';
  import { track } from '../lib/busy.svelte';
  import { apiBase, DEFAULT_API, inClaude as runsInClaude, setApiBase } from '../lib/config';
  import { normalize, wallet } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { todayISO } from '../lib/dates';

  let catKind = $state<'expense' | 'income'>('expense');
  let newCat = $state('');
  let importText = $state('');
  let importError = $state('');
  let confirmReset = $state(false);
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

  function removeCat(c: string) {
    wallet.setCategories(catKind, cats.filter((x) => x !== c));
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
    importing = true;
    try {
      const n = `${parsed.movements.length} movimientos y ${parsed.plans.length} planes de cuotas`;
      const r = await wallet.replaceAll(parsed);
      importText = '';
      toasts.show(r === 'failed' ? `Restaurado en este dispositivo (${n}). No se pudo subir todo a la API.` : `Restaurado: ${n}`);
    } finally {
      importing = false;
    }
  }

  async function resetAll() {
    resetting = true;
    try {
      await wallet.startEmpty();
      confirmReset = false;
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
    setApiBase(url);
    testing = true;
    try {
      if (!url) {
        await wallet.loadRemote();
        toasts.show('API desactivada. Los datos quedan en este dispositivo.');
        return;
      }
      const ok = await wallet.loadRemote();
      toasts.show(ok ? 'Conectado a la API' : 'No se pudo conectar. Revisá la URL y que tengas internet.');
    } finally {
      testing = false;
    }
  }

  async function onFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) await doImport(await track(f.text()));
  }
</script>

<h1 class="title">Ajustes</h1>

<div class="grid">
  <section class="card">
    <h2>Cotizaciones</h2>
    <p class="muted">El dólar blue se toma de DolarApi y la UVA de ArgentinaDatos (datos del BCRA). Se actualizan solas al abrir la app; tocá una para actualizarla o cargarla a mano.</p>
    <RatesBar />
  </section>

  <section class="card">
    <h2>Conexión con la API</h2>
    <p class="muted">Los movimientos y los planes de cuotas se guardan en esta API cada vez que cargás, editás o borrás algo. Si no hay conexión, quedan en este dispositivo y se suben después.</p>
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
      {#if wallet.apiStatus === 'ok'}Conectada.{:else if wallet.apiStatus === 'error'}Sin conexión con la API.{:else if wallet.apiStatus === 'loading'}<Spinner size={14} /> Conectando…{:else if runsInClaude()}Desactivada en la página de Claude, que bloquea las conexiones a otros sitios. Funciona en GitHub Pages o en tu computadora.{:else}Desactivada: solo se guarda en este dispositivo.{/if}
      {#if wallet.pending} {wallet.pending} cambios sin subir.{/if}
    </p>
  </section>

  <section class="card">
    <h2>Categorías</h2>
    <div class="seg" role="group" aria-label="Tipo de categoría">
      <button aria-pressed={catKind === 'expense'} onclick={() => (catKind = 'expense')}>Gastos</button>
      <button aria-pressed={catKind === 'income'} onclick={() => (catKind = 'income')}>Ingresos</button>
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
    <h2>Tus datos</h2>
    <p class="muted">
      {#if wallet.sync === 'synced' || wallet.sync === 'saving'}
        Se guardan en tu cuenta de Claude, privados: solo vos los ves, desde cualquier dispositivo.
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
    {#if confirmReset}
      <div class="btns">
        <button class="btn danger" disabled={resetting} onclick={resetAll}>
          {#if resetting}<Spinner /> Borrando{:else}Sí, borrar todo{/if}
        </button>
        <button class="btn ghost" disabled={resetting} onclick={() => (confirmReset = false)}>Cancelar</button>
      </div>
    {:else}
      <div class="btns">
        <button class="btn danger" onclick={() => (confirmReset = true)}>Borrar todo</button>
        <button class="btn ghost" onclick={() => { wallet.loadSample(); toasts.show('Datos de ejemplo cargados'); }}>Ver datos de ejemplo</button>
      </div>
    {/if}
  </section>
</div>

<style>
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
  .status { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; color: var(--muted); }
  .status.err { color: var(--negative); }
  textarea.input { min-height: 90px; resize: vertical; font-family: ui-monospace, monospace; font-size: 14px; }
</style>
