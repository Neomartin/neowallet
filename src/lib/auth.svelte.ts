import { apiBase, inClaude } from './config';

const KEY = 'neowallet:session';
const GUEST_KEY = 'neowallet:guest';

export interface AccountUser {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  hasPassword: boolean;
  hasGoogle: boolean;
}

interface Session {
  accessToken: string;
  refreshToken: string;
  /** Cuándo vence el access token (ms desde epoch). */
  expiresAt: number;
  user: AccountUser;
}

/** Error del servidor de cuentas. `message` ya viene en español. */
export class AuthError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    return s?.accessToken && s.refreshToken && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

function writeSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento: la sesión dura lo que dure la pestaña */
  }
}

function readGuest(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const base = apiBase();
  if (!base) throw new AuthError('La API está desactivada', 0, 'DISABLED');
  const ctrl = new AbortController();
  // Margen para el primer pedido tras un rato sin uso: el servidor puede tardar unos segundos en despertar.
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(base + path, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data: any;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!res.ok) {
      const issue = data?.issues?.[0]?.message as string | undefined;
      throw new AuthError(issue ?? data?.error ?? `Error ${res.status}`, res.status, data?.code);
    }
    return data as T;
  } catch (e) {
    if (e instanceof AuthError) throw e;
    throw new AuthError('No se pudo conectar con el servidor. Revisá tu conexión.', 0, 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

interface SessionResponse {
  user: AccountUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

class Auth {
  session = $state<Session | null>(readSession());
  /** Eligió usar la app sin cuenta: los datos quedan en este navegador. */
  guest = $state(readGuest());
  /** Aviso para la pantalla de ingreso (por ejemplo, que la sesión venció). */
  notice = $state('');
  #refreshing: Promise<boolean> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      // Otra pestaña inició o cerró sesión, o renovó el token: nos quedamos con lo último.
      window.addEventListener('storage', (e) => {
        if (e.key === KEY) this.session = readSession();
        if (e.key === GUEST_KEY) this.guest = readGuest();
      });
    }
  }

  get authed() {
    return !!this.session;
  }

  get user(): AccountUser | null {
    return this.session?.user ?? null;
  }

  /** ¿Hay que mostrar la pantalla de ingreso? Solo si hay API, no hay sesión y no eligió seguir sin cuenta. */
  get needsLogin() {
    return !!apiBase() && !inClaude() && !this.session && !this.guest;
  }

  #setSession(r: SessionResponse) {
    this.session = {
      accessToken: r.accessToken,
      refreshToken: r.refreshToken,
      expiresAt: Date.now() + r.expiresIn * 1000,
      user: r.user,
    };
    writeSession(this.session);
    this.notice = '';
    this.setGuest(false);
  }

  setGuest(v: boolean) {
    this.guest = v;
    try {
      if (v) localStorage.setItem(GUEST_KEY, '1');
      else localStorage.removeItem(GUEST_KEY);
    } catch {
      /* sin almacenamiento */
    }
  }

  async register(email: string, password: string, name?: string) {
    this.#setSession(await post<SessionResponse>('/auth/register', { email, password, ...(name?.trim() ? { name: name.trim() } : {}) }));
  }

  async login(email: string, password: string) {
    this.#setSession(await post<SessionResponse>('/auth/login', { email, password }));
  }

  async google(idToken: string) {
    this.#setSession(await post<SessionResponse>('/auth/google', { idToken }));
  }

  /** Cierra la sesión en el servidor (si se puede) y en este dispositivo. */
  async logout() {
    const token = this.session?.refreshToken;
    this.expire();
    if (token) {
      try {
        await post('/auth/logout', { refreshToken: token });
      } catch {
        /* sin conexión: el token vence solo */
      }
    }
  }

  /** Borra la sesión de este dispositivo sin avisar al servidor. */
  expire() {
    this.session = null;
    writeSession(null);
  }

  /**
   * Access token vigente; si está por vencer, lo renueva antes. null si no hay sesión
   * o no se pudo renovar (sin conexión o sesión vencida).
   */
  async accessToken(): Promise<string | null> {
    if (!this.session) return null;
    if (this.session.expiresAt - Date.now() < 30_000) await this.refresh();
    return this.session?.accessToken ?? null;
  }

  /**
   * Renueva la sesión con el refresh token. true = hay sesión vigente. Varias llamadas a la vez comparten un solo pedido.
   * `rejected`: el access token que el servidor acaba de rechazar, para no dar por buena una sesión que no sirve.
   */
  refresh(rejected?: string): Promise<boolean> {
    this.#refreshing ??= this.#doRefresh(rejected).finally(() => (this.#refreshing = null));
    return this.#refreshing;
  }

  async #doRefresh(rejected?: string): Promise<boolean> {
    // Otra pestaña pudo haber renovado y rotado el token: si ya hay uno distinto y vigente, lo usamos.
    const latest = readSession();
    if (latest) this.session = latest;
    const current = this.session;
    if (!current) return false;
    const fresh = rejected ? current.accessToken !== rejected : current.expiresAt - Date.now() > 30_000;
    if (fresh) return true;
    try {
      this.#setSession(await post<SessionResponse>('/auth/refresh', { refreshToken: current.refreshToken }));
      return true;
    } catch (e) {
      // El servidor dijo que la sesión no sirve más: hay que ingresar de nuevo. Un corte de red no la pierde.
      if (e instanceof AuthError && e.status === 401) {
        this.expire();
        this.notice = 'Tu sesión venció. Ingresá de nuevo.';
      }
      return false;
    }
  }
}

export const auth = new Auth();

/** ¿Se puede sincronizar con la API? Hace falta la URL y una sesión iniciada. */
export const apiOn = (): boolean => !!apiBase() && auth.authed;
