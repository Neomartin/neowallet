import { GOOGLE_CLIENT_ID } from './config';

/** Parte de la API de Google Identity Services que usamos. */
interface GoogleId {
  initialize(config: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup' }): void;
  renderButton(el: HTMLElement, options: Record<string, unknown>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

/** ¿Está configurado el ingreso con Google (hay Client ID)? */
export const googleConfigured = (): boolean => !!GOOGLE_CLIENT_ID;

let loading: Promise<boolean> | null = null;

/**
 * Carga el script de Google. Devuelve false si no hay Client ID o el script no llega
 * (sin internet, bloqueado, o dentro de la página de Claude): en ese caso el botón no se muestra.
 */
export function loadGoogle(): Promise<boolean> {
  if (!GOOGLE_CLIENT_ID) return Promise.resolve(false);
  loading ??= new Promise<boolean>((resolve) => {
    if (window.google?.accounts?.id) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(!!window.google?.accounts?.id);
    s.onerror = () => {
      loading = null; // permite reintentar al volver a mostrar la pantalla
      resolve(false);
    };
    setTimeout(() => resolve(false), 10000);
    document.head.append(s);
  });
  return loading;
}

/** Dibuja el botón oficial "Continuar con Google". `onCredential` recibe el ID token. */
export function renderGoogleButton(el: HTMLElement, onCredential: (idToken: string) => void, dark: boolean): void {
  const id = window.google?.accounts?.id;
  if (!id) return;
  id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => onCredential(r.credential), ux_mode: 'popup' });
  el.replaceChildren();
  id.renderButton(el, {
    type: 'standard',
    theme: dark ? 'filled_black' : 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'pill',
    logo_alignment: 'left',
    width: Math.min(360, Math.max(200, el.clientWidth || 320)),
    locale: 'es',
  });
}
