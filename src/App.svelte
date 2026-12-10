<script lang="ts">
  import Icon from './components/Icon.svelte';
  import Toasts from './components/Toasts.svelte';
  import BusyBar from './components/BusyBar.svelte';
  import Spinner from './components/Spinner.svelte';
  import RateMini from './components/RateMini.svelte';
  import PayDialog from './components/PayDialog.svelte';
  import ConfirmDialog from './components/ConfirmDialog.svelte';
  import Inicio from './components/Inicio.svelte';
  import Movimientos from './components/Movimientos.svelte';
  import Formulario from './components/Formulario.svelte';
  import Cuotas from './components/Cuotas.svelte';
  import Proyeccion from './components/Proyeccion.svelte';
  import Ajustes from './components/Ajustes.svelte';
  import Login from './components/Login.svelte';
  import { auth } from './lib/auth.svelte';
  import { router, type Route } from './lib/router.svelte';
  import { busy } from './lib/busy.svelte';
  import { theme } from './lib/theme.svelte';
  import { wallet } from './lib/store.svelte';
  import { pay } from './lib/pay.svelte';
  import { confirmDialog } from './lib/confirm.svelte';

  const nav: { route: Route; label: string; icon: string }[] = [
    { route: 'inicio', label: 'Inicio', icon: 'home' },
    { route: 'movimientos', label: 'Movimientos', icon: 'list' },
    { route: 'nuevo', label: 'Cargar', icon: 'plus' },
    { route: 'cuotas', label: 'Cuotas', icon: 'card' },
    { route: 'proyeccion', label: 'Proyección', icon: 'chart' },
  ];

  const syncLabel = $derived.by(() => {
    if (busy.active) return 'Sincronizando…';
    if (wallet.apiStatus === 'ok') return wallet.pending ? `${wallet.pending} cambios sin subir` : 'Guardado en tu cuenta';
    if (wallet.apiStatus === 'error') return 'Sin conexión con tu cuenta. Guardado en este dispositivo';
    if (auth.guest && !auth.authed && wallet.sync === 'local') return 'Sin cuenta: guardado en este navegador';
    return {
      local: 'Guardado en este navegador',
      connecting: 'Conectando…',
      synced: 'Guardado en tu cuenta',
      saving: 'Guardando…',
      offline: 'Sin conexión, guardado en este navegador',
    }[wallet.sync];
  });
</script>

<BusyBar />

<ConfirmDialog />

{#if pay.paying}
  <PayDialog plan={pay.paying.plan} ym={pay.paying.ym} onconfirm={(a, c) => pay.confirm(a, c)} onclose={() => pay.close()} />
{/if}

{#if auth.needsLogin}
  <Login />
  <Toasts />
{:else}
<div class="shell">
  <aside class="rail">
    <a class="brand" href="#inicio" onclick={(e) => { e.preventDefault(); router.go('inicio'); }}>
      <span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>
      NeoWallet
    </a>
    <nav aria-label="Secciones">
      {#each nav as item}
        <a
          href={'#' + item.route}
          class:active={router.route === item.route}
          class:cta={item.route === 'nuevo'}
          aria-current={router.route === item.route ? 'page' : undefined}
          onclick={(e) => { e.preventDefault(); router.go(item.route); }}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </a>
      {/each}
    </nav>
    <div class="rail-foot">
      <a
        href="#ajustes"
        class:active={router.route === 'ajustes'}
        onclick={(e) => { e.preventDefault(); router.go('ajustes'); }}
      >
        <Icon name="gear" /><span>Ajustes</span>
      </a>
      <button class="themebtn" onclick={() => theme.toggle()}>
        <Icon name={theme.dark ? 'sun' : 'moon'} /><span>{theme.dark ? 'Modo claro' : 'Modo oscuro'}</span>
      </button>
      <RateMini up />
      <p class="sync small muted">
        {#if busy.active}<Spinner size={16} />{:else}<Icon name="cloud" size={16} />{/if}
        {syncLabel}
      </p>
    </div>
  </aside>

  <header class="topbar" class:hide={router.route === 'nuevo'}>
    <a class="brand" href="#inicio" onclick={(e) => { e.preventDefault(); router.go('inicio'); }}>
      <span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>
      NeoWallet
    </a>
    <span class="top-right">
      <RateMini />
      {#if busy.active && wallet.rateStatus.USD !== 'loading' && wallet.rateStatus.UVA !== 'loading'}<span class="busy-chip" role="status"><Spinner size={16} label="Sincronizando" /></span>{/if}
      <button class="icon-btn" aria-label={theme.dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} onclick={() => theme.toggle()}><Icon name={theme.dark ? 'sun' : 'moon'} /></button>
      <button class="icon-btn" aria-label="Ajustes" onclick={() => router.go('ajustes')}><Icon name="gear" /></button>
    </span>
  </header>

  <main>
    {#if wallet.state.sample && router.route !== 'ajustes'}
      <div class="sample-note small">
        <span>Estás viendo <b>datos de ejemplo</b>. Se borran solos cuando cargás tu primer movimiento.</span>
        <button class="btn ghost small" onclick={async () => { if (await confirmDialog.ask({ title: '¿Empezar vacío?', message: 'Se descartan los datos de ejemplo y arrancás sin movimientos ni cuotas.', confirmLabel: 'Empezar vacío', danger: true })) wallet.startEmpty(); }}>Empezar vacío</button>
      </div>
    {/if}

    {#if wallet.loading}
      <div class="loading" role="status">
        <Spinner size={30} />
        <p>Cargando tus datos…</p>
      </div>
    {:else}
    {#key router.route + JSON.stringify(router.params)}
      <div class="view">
        {#if router.route === 'inicio'}
          <Inicio />
        {:else if router.route === 'movimientos'}
          <Movimientos />
        {:else if router.route === 'nuevo'}
          <Formulario />
        {:else if router.route === 'cuotas'}
          <Cuotas />
        {:else if router.route === 'proyeccion'}
          <Proyeccion />
        {:else}
          <Ajustes />
        {/if}
      </div>
    {/key}
    {/if}
  </main>

  <nav class="tabbar" aria-label="Secciones">
    {#each nav as item}
      <a
        href={'#' + item.route}
        class:active={router.route === item.route}
        class:cta={item.route === 'nuevo'}
        aria-current={router.route === item.route ? 'page' : undefined}
        onclick={(e) => { e.preventDefault(); router.go(item.route); }}
      >
        <span class="ico"><Icon name={item.icon} /></span>
        <span class="lbl">{item.label}</span>
      </a>
    {/each}
  </nav>

  <Toasts />
</div>
{/if}

<style>
  .shell { min-height: 100dvh; position: relative; }
  main {
    width: 90%; max-width: 1120px; margin: 0 auto; box-sizing: border-box; min-width: 0;
    padding: 8px max(4vw, 16px) calc(var(--nav-h) + 32px + env(safe-area-inset-bottom));
  }
  .view { animation: in 0.22s ease-out; }
  @keyframes in { from { opacity: 0; transform: translateY(6px); } }

  .brand {
    display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink);
    font-family: var(--font-display); font-weight: 800; font-size: 20px; letter-spacing: -0.02em;
  }
  .logo { display: inline-grid; grid-template-columns: repeat(3, 7px); gap: 3px; align-items: end; height: 22px; }
  .logo i { display: block; border-radius: 2px; background: var(--logo-1); }
  .logo i:nth-child(1) { height: 22px; }
  .logo i:nth-child(2) { height: 15px; background: var(--logo-2); }
  .logo i:nth-child(3) { height: 9px; background: var(--logo-3); }

  .topbar {
    position: sticky; top: 0; z-index: 20; display: flex; justify-content: space-between; align-items: center;
    padding: 10px max(4vw, 16px); background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  }

  .topbar.hide { display: none; }
  .top-right { display: inline-flex; align-items: center; gap: 4px; }
  .busy-chip { display: inline-grid; place-items: center; width: 36px; height: 36px; color: var(--cobalt); }
  .loading {
    display: grid; justify-items: center; align-content: center; gap: 14px; min-height: 55dvh;
    color: var(--muted); font-weight: 600;
  }
  .sample-note {
    display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; justify-content: space-between;
    padding: 10px 10px 10px 16px; margin-bottom: 16px; border-radius: var(--radius-m);
    background: var(--cobalt-soft);
  }

  /* barra inferior (celular) */
  .tabbar {
    position: fixed; z-index: 30; left: 0; right: 0; bottom: 0;
    display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
    height: calc(var(--nav-h) + env(safe-area-inset-bottom)); padding: 6px 6px env(safe-area-inset-bottom);
    background: color-mix(in srgb, var(--surface) 92%, transparent);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    border-top: 1px solid var(--line);
  }
  .tabbar a {
    display: grid; justify-items: center; align-content: center; gap: 2px; text-decoration: none;
    color: var(--muted); font-size: 11.5px; font-weight: 600; border-radius: 14px;
  }
  .tabbar a { position: relative; }
  .tabbar a.active { color: var(--cobalt); font-weight: 800; }
  .tabbar a:not(.cta) .ico {
    display: grid; place-items: center; width: 54px; height: 30px; border-radius: 999px; transition: background 0.15s;
  }
  .tabbar a.active:not(.cta) .ico { background: var(--cobalt-soft); }
  .tabbar a.active.cta .ico { outline: 3px solid var(--cobalt-soft); outline-offset: 2px; }
  .tabbar a.active.cta .lbl { color: var(--cobalt); font-weight: 800; }
  :global(:root[data-theme='dark']) .tabbar a.active { color: #9fb0f6; }
  @media (prefers-color-scheme: dark) { :global(:root:not([data-theme='light'])) .tabbar a.active { color: #9fb0f6; } }
  .tabbar a.cta .ico {
    width: 46px; height: 46px; display: grid; place-items: center; border-radius: 16px;
    background: var(--cobalt); color: var(--on-cobalt); margin-top: -18px; box-shadow: 0 8px 18px -8px var(--cobalt);
  }
  .tabbar a.cta .lbl { color: var(--ink); }

  /* riel lateral (escritorio) */
  .rail { display: none; }
  @media (min-width: 900px) {
    .topbar, .tabbar, .topbar.hide { display: none; }
    .shell { display: grid; grid-template-columns: 240px minmax(0, 1fr); }
    .rail {
      display: flex; flex-direction: column; gap: 28px; position: sticky; top: 0; height: 100dvh;
      padding: 26px 16px; border-right: 1px solid var(--line);
    }
    .rail .brand { padding: 0 10px; }
    .rail nav { display: grid; gap: 4px; }
    .rail a:not(.brand) {
      display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 0 14px; border-radius: 12px;
      text-decoration: none; color: var(--muted); font-weight: 600;
    }
    .rail a:not(.brand):hover { background: var(--field); color: var(--ink); }
    .rail a.active { background: var(--cobalt-soft); color: var(--ink); }
    .rail a.cta { background: var(--cobalt); color: var(--on-cobalt); margin: 6px 0; }
    .rail a.cta:hover { background: var(--cobalt-ink); color: var(--on-cobalt); }
    .themebtn { display: flex; align-items: center; gap: 12px; padding: 10px; border: 0; border-radius: var(--radius-m); background: none; color: var(--muted); font-weight: 600; font-size: 16px; text-align: left; }
    .themebtn:hover { background: var(--field); color: var(--ink); }
    .rail-foot { margin-top: auto; display: grid; gap: 10px; }
    .sync { display: flex; gap: 6px; align-items: center; padding: 0 14px; }
    main { padding: 28px 40px 48px; }
  }
</style>
