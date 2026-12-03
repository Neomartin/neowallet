<script lang="ts">
  import Spinner from './Spinner.svelte';
  import { auth, AuthError } from '../lib/auth.svelte';
  import { googleConfigured, loadGoogle, renderGoogleButton } from '../lib/google';
  import { theme } from '../lib/theme.svelte';
  import { wallet } from '../lib/store.svelte';

  let mode = $state<'login' | 'register'>('login');
  let email = $state('');
  let password = $state('');
  let name = $state('');
  let show = $state(false);
  let busy = $state(false);
  let error = $state('');
  let googleEl = $state<HTMLDivElement>();
  let googleReady = $state(false);

  const register = $derived(mode === 'register');

  async function finish(run: () => Promise<void>) {
    error = '';
    busy = true;
    try {
      await run();
      // Ya hay sesión: la app reemplaza esta pantalla y acá se traen (o suben) los datos.
      await wallet.afterSignIn();
    } catch (e) {
      error = e instanceof AuthError ? e.message : 'Algo salió mal. Probá de nuevo.';
    } finally {
      busy = false;
    }
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    void finish(() => (register ? auth.register(email.trim(), password, name) : auth.login(email.trim(), password)));
  }

  function onGoogle(idToken: string) {
    if (!busy) void finish(() => auth.google(idToken));
  }

  // El botón de Google lo dibuja el script de Google; se vuelve a dibujar si cambia el tema.
  $effect(() => {
    const el = googleEl;
    const dark = theme.dark;
    if (!el || !googleConfigured()) return;
    let cancelled = false;
    loadGoogle().then((ok) => {
      if (cancelled || !ok) return;
      googleReady = true;
      renderGoogleButton(el, onGoogle, dark);
    });
    return () => {
      cancelled = true;
    };
  });

  function setMode(m: 'login' | 'register') {
    mode = m;
    error = '';
  }
</script>

<div class="wrap">
  <div class="panel">
    <div class="brand">
      <span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>
      NeoWallet
    </div>

    <h1>{register ? 'Creá tu cuenta' : 'Ingresá a tu cuenta'}</h1>
    <p class="muted lead">Tus movimientos, cuotas y ajustes quedan guardados en tu cuenta y los ves desde cualquier dispositivo.</p>

    <div class="seg" role="group" aria-label="Ingresar o crear cuenta">
      <button type="button" aria-pressed={!register} onclick={() => setMode('login')}>Ingresar</button>
      <button type="button" aria-pressed={register} onclick={() => setMode('register')}>Crear cuenta</button>
    </div>

    {#if auth.notice}<p class="notice small" role="status">{auth.notice}</p>{/if}

    {#if googleConfigured()}
      <div class="google" class:hidden={!googleReady} bind:this={googleEl} aria-label="Continuar con Google"></div>
      {#if googleReady}<p class="or small muted"><span>o con tu email</span></p>{/if}
    {/if}

    <form onsubmit={submit} class="form">
      {#if register}
        <label class="field">
          <span>Nombre (opcional)</span>
          <input class="input" type="text" autocomplete="name" maxlength="100" bind:value={name} />
        </label>
      {/if}
      <label class="field">
        <span>Email</span>
        <input class="input" type="email" inputmode="email" autocomplete="email" required autocapitalize="off" spellcheck="false" bind:value={email} />
      </label>
      <label class="field">
        <span>Contraseña</span>
        <span class="pw">
          <input
            class="input"
            type={show ? 'text' : 'password'}
            autocomplete={register ? 'new-password' : 'current-password'}
            required
            minlength={register ? 8 : 1}
            maxlength="72"
            bind:value={password}
          />
          <button type="button" class="toggle small" onclick={() => (show = !show)} aria-pressed={show}>{show ? 'Ocultar' : 'Mostrar'}</button>
        </span>
        {#if register}<small class="muted">Al menos 8 caracteres.</small>{/if}
      </label>

      {#if error}<p class="err small" role="alert">{error}</p>{/if}

      <button class="btn" type="submit" disabled={busy}>
        {#if busy}<Spinner /> {register ? 'Creando cuenta' : 'Ingresando'}{:else}{register ? 'Crear cuenta' : 'Ingresar'}{/if}
      </button>
    </form>

    <button type="button" class="btn ghost" onclick={() => auth.setGuest(true)} disabled={busy}>Seguir sin cuenta</button>
    <p class="small muted guest">Sin cuenta, los datos quedan solo en este navegador. Podés crear una cuenta después y se suben.</p>
  </div>
</div>

<style>
  .wrap { min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; }
  .panel {
    width: 100%; max-width: 420px; display: grid; gap: 14px;
    padding: 28px 22px; border-radius: var(--radius-l); background: var(--surface); box-shadow: var(--shadow);
  }
  .brand {
    display: inline-flex; align-items: center; gap: 10px; font-family: var(--font-display);
    font-weight: 800; font-size: 20px; letter-spacing: -0.02em;
  }
  .logo { display: inline-grid; grid-template-columns: repeat(3, 7px); gap: 3px; align-items: end; height: 22px; }
  .logo i { display: block; border-radius: 2px; background: var(--cobalt); }
  .logo i:nth-child(1) { height: 22px; }
  .logo i:nth-child(2) { height: 15px; background: var(--s-cuotas); }
  .logo i:nth-child(3) { height: 9px; background: var(--s-loans); }
  h1 { font-size: clamp(24px, 6vw, 30px); }
  .lead { margin-top: -6px; }
  .form { display: grid; gap: 12px; }
  .pw { position: relative; display: block; }
  .pw .input { width: 100%; padding-right: 84px; }
  .toggle {
    position: absolute; right: 6px; top: 50%; transform: translateY(-50%); min-height: 36px; padding: 0 10px;
    border: 0; border-radius: var(--radius-s); background: none; color: var(--cobalt); font-weight: 700;
  }
  /* El botón de Google es un iframe claro: si la página está en oscuro, el navegador le pinta un fondo blanco opaco.
     Con color-scheme: light acá el iframe queda transparente y se ve solo el botón. */
  .google { display: flex; justify-content: center; min-height: 44px; color-scheme: light; }
  .google.hidden { display: none; }
  .or { display: flex; align-items: center; gap: 10px; }
  .or::before, .or::after { content: ''; flex: 1; height: 1px; background: var(--line); }
  .err { color: var(--negative); }
  .notice { padding: 10px 14px; border-radius: var(--radius-m); background: var(--cobalt-soft); }
  .guest { text-align: center; margin-top: -4px; }
</style>
